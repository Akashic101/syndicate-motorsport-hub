<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { track } from '#lib/analytics.ts';
	import CircuitPicker from '#lib/components/CircuitPicker.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import {
		driverHref,
		settingsHref,
		trackGameMapHref,
		trackHref,
		trackOfTheDayHref
	} from '#lib/links.ts';
	import {
		BOARD_PERIODS,
		MAX_GUESSES,
		shareText,
		TONE_EMOJI,
		type BoardPeriod,
		type Boards,
		type CircuitOption,
		type GameState,
		type PuzzleInfo
	} from '#lib/track-game.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Replaced when the server says a new puzzle has started since the page was loaded.
	let puzzle = $derived<PuzzleInfo>(data.puzzle);

	const STORE = 'track-of-the-day';

	let game = $state<GameState | null>(null);
	let boards = $state<Boards | null>(null);
	let boardFailed = $state(false);
	let period = $state<BoardPeriod>('month');
	let picked = $state<CircuitOption | null>(null);
	let busy = $state(false);
	let problem = $state('');
	let copied = $state(false);
	let countdown = $state('');

	const over = $derived(game !== null && game.status !== 'playing');
	const already = $derived(!!picked && !!game?.guesses.some((g) => g.id === picked?.id));

	/** Guests: this round's guesses, kept in this browser only. */
	function stored(): string[] {
		try {
			const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as {
				round: string;
				guesses: string[];
			} | null;
			return saved?.round === puzzle.round && Array.isArray(saved.guesses) ? saved.guesses : [];
		} catch {
			return [];
		}
	}

	async function play(guess: string | null) {
		if (busy) return;
		busy = true;
		problem = '';
		try {
			const send = () =>
				fetch(resolve('/track-of-the-day/play'), {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ round: puzzle.round, guess, guesses: stored() })
				});
			let res = await send();
			if (res.status === 409) {
				// A new puzzle: switch to it, without the guess for the old one.
				puzzle = (await res.json()) as PuzzleInfo;
				guess = null;
				picked = null;
				void loadBoards();
				res = await send();
				problem = 'A new puzzle has started.';
			}
			if (!res.ok) throw new Error(String(res.status));
			const next = (await res.json()) as GameState;
			game = next;
			if (!next.guid) {
				try {
					localStorage.setItem(
						STORE,
						JSON.stringify({ round: next.round, guesses: next.guesses.map((g) => g.id) })
					);
				} catch {
					// Private browsing: the game just isn't remembered.
				}
			}
			if (guess) {
				picked = null;
				if (next.status !== 'playing') {
					track('track-game-finish', { status: next.status, guesses: next.guesses.length });
					void loadBoards();
				}
			}
		} catch {
			problem = "That didn't work. Please try again.";
		} finally {
			busy = false;
		}
	}

	async function loadBoards() {
		try {
			const res = await fetch(resolve('/track-of-the-day/board'));
			if (!res.ok) throw new Error(String(res.status));
			boards = (await res.json()) as Boards;
			boardFailed = false;
		} catch {
			boardFailed = true;
		}
	}

	async function share() {
		if (!game) return;
		try {
			await navigator.clipboard.writeText(
				shareText(game, new URL(trackOfTheDayHref(), page.url.origin).href)
			);
			copied = true;
			track('track-game-share');
			setTimeout(() => (copied = false), 2000);
		} catch {
			problem = "Your browser didn't allow copying.";
		}
	}

	const berlin = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	});
	/** Time until midnight in Germany, when the next puzzle starts. */
	function tick() {
		const [h, m] = berlin.format(new Date()).split(':').map(Number);
		const left = 24 * 60 - (h * 60 + m);
		countdown = `${Math.floor(left / 60)} h ${left % 60} min`;
	}

	onMount(() => {
		void play(null);
		void loadBoards();
		tick();
		const timer = setInterval(tick, 15_000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head>
	<title>Track of the Day · Syndicate Motorsport</title>
</svelte:head>
<Seo
	title="Track of the Day"
	description="Guess the circuit from its outline. Six guesses, a new track every day."
/>

<PageHeader
	title="Track of the Day"
	description="Guess the circuit from its outline. You have six guesses, and every wrong one unlocks a clue."
/>

<div class="grid items-start gap-10 lg:grid-cols-[3fr_2fr]">
	<section aria-labelledby="puzzle" class="min-w-0">
		<h2 id="puzzle" class="mb-4 eyebrow">Puzzle #{puzzle.number}</h2>
		<div class="rounded-lg border bg-card p-6">
			<img
				src={trackGameMapHref(puzzle.round)}
				alt="Outline of today's circuit"
				class="mx-auto h-72 w-full object-contain sm:h-96"
			/>
		</div>

		{#if game && over}
			<div class="mt-6 overflow-hidden rounded-lg border bg-card" role="status">
				{#if game.photo}
					<img src={game.photo} alt="" class="max-h-72 w-full object-cover" />
				{/if}
				<div class="p-5">
					<p class="eyebrow text-primary">
						{game.status === 'solved'
							? `Solved in ${game.guesses.length} of ${MAX_GUESSES}`
							: 'Out of guesses'}
					</p>
					{#if game.answer}
						<p class="mt-2 display text-2xl sm:text-3xl">{game.answer.name}</p>
						<p class="mt-1 text-muted-foreground">{game.answer.country}</p>
					{/if}
					{#if game.reward}
						<p class="mt-3 font-semibold">
							+{game.reward.xp} XP · {game.reward.points}
							{game.reward.points === 1 ? 'point' : 'points'} · {game.reward.streak}-day streak
						</p>
						<p class="text-sm text-muted-foreground">
							XP shows on your profile after the next hourly update.
						</p>
					{/if}
					<div class="mt-5 flex flex-wrap items-center gap-3">
						<button
							type="button"
							onclick={share}
							class="min-h-11 rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90"
						>
							{copied ? 'Copied' : 'Copy result'}
						</button>
						{#if game.answer}
							<a
								href={trackHref(game.answer.track)}
								class="inline-flex min-h-11 items-center rounded-md border border-input px-5 font-bold hover:border-primary"
							>
								Track page
							</a>
						{/if}
						<span class="text-sm text-muted-foreground">Next track in {countdown}</span>
					</div>
				</div>
			</div>
		{:else}
			<form
				class="mt-6 flex items-end gap-3"
				onsubmit={(e) => {
					e.preventDefault();
					if (picked && !already) void play(picked.id);
				}}
			>
				<div class="min-w-0 flex-1">
					<label for="circuit" class="mb-1.5 block text-sm font-semibold">
						Guess {(game?.guesses.length ?? 0) + 1} of {MAX_GUESSES}
					</label>
					<CircuitPicker id="circuit" options={data.options} bind:picked disabled={!game} />
				</div>
				<button
					type="submit"
					disabled={!picked || already || busy}
					class="h-12 rounded-md bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
				>
					Guess
				</button>
			</form>
		{/if}
		<p class="mt-2 text-sm text-destructive" role="alert">
			{already ? 'You have already guessed that one.' : problem}
		</p>

		{#if game?.guesses.length}
			<ol class="mt-4 divide-y rounded-lg border bg-card" aria-label="Your guesses">
				{#each game.guesses as g (g.id)}
					<li class="flex min-h-12 items-center gap-3 px-4 py-2">
						<span aria-hidden="true">{TONE_EMOJI[g.tone]}</span>
						<span class="min-w-0 flex-1 truncate font-semibold">{g.name}</span>
						{#if g.arrow}
							<span class="shrink-0 text-muted-foreground num">
								{g.km.toLocaleString('en-GB')} km
							</span>
							<span class="shrink-0">{g.arrow}</span>
						{:else}
							<span class="shrink-0 font-semibold text-primary">Correct</span>
						{/if}
					</li>
				{/each}
			</ol>
			<p class="mt-2 text-xs text-muted-foreground">
				The arrow points from your guess to the answer. 🟥 over 2,000 km · 🟨 under 2,000 km · 🟩
				under 500 km
			</p>
		{/if}

		{#if game?.clues.length}
			<h2 class="mt-8 mb-3 eyebrow">Clues</h2>
			<dl class="grid gap-3 sm:grid-cols-2">
				{#each game.clues as c (c.label)}
					<div class="rounded-lg border bg-card px-4 py-3">
						<dt class="text-sm text-muted-foreground">{c.label}</dt>
						<dd class="font-semibold">{c.value}</dd>
					</div>
				{/each}
			</dl>
			{#if game.photo && !over}
				<img
					src={game.photo}
					alt="Preview of today's circuit"
					class="mt-3 w-full rounded-lg border"
				/>
			{/if}
		{/if}
	</section>

	<section aria-labelledby="board" class="min-w-0">
		<h2 id="board" class="mb-4 eyebrow">Leaderboard</h2>
		<div class="mb-3 flex gap-1" role="group" aria-label="Period">
			{#each Object.entries(BOARD_PERIODS) as [key, label] (key)}
				<button
					type="button"
					aria-pressed={period === key}
					onclick={() => (period = key as BoardPeriod)}
					class="min-h-11 rounded-md px-3 text-sm font-bold hover:text-primary aria-pressed:bg-secondary aria-pressed:text-primary"
				>
					{label}
				</button>
			{/each}
		</div>
		{#if boardFailed}
			<p class="text-muted-foreground">The leaderboard couldn't be loaded.</p>
		{:else if period === 'today' && !over}
			<p class="text-muted-foreground">Finish today's puzzle to see how everyone did.</p>
		{:else if boards && !boards[period].length}
			<p class="text-muted-foreground">Nobody is on the board yet.</p>
		{:else if boards}
			<div class="overflow-x-auto rounded-lg border bg-card">
				<table class="w-full text-sm">
					<thead>
						<tr class="text-left text-xs text-muted-foreground">
							<th class="py-3 pl-4 font-bold">#</th>
							<th class="px-3 py-3 font-bold">Driver</th>
							<th class="px-3 py-3 text-right font-bold">Solved</th>
							<th class="px-3 py-3 text-right font-bold">Streak</th>
							<th class="py-3 pr-4 text-right font-bold">Points</th>
						</tr>
					</thead>
					<tbody>
						{#each boards[period] as r (r.guid)}
							<tr class={['border-t', r.guid === game?.guid && 'bg-secondary']}>
								<td class="py-2.5 pl-4 num">{r.place}</td>
								<td class="max-w-40 truncate px-3 py-2.5 font-semibold">
									{#if r.hasPage}
										<a class="hover:text-primary" href={driverHref(r.guid)}>{r.name}</a>
									{:else}
										{r.name}
									{/if}
								</td>
								<td
									class="px-3 py-2.5 text-right num"
									title={r.avgGuesses ? `${r.avgGuesses} guesses on average` : undefined}
								>
									{r.solved}/{r.played}
								</td>
								<td class="px-3 py-2.5 text-right num" title="Longest: {r.bestStreak}">
									{r.streak}
								</td>
								<td class="py-2.5 pr-4 text-right font-bold num">{r.points}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="text-muted-foreground">Loading…</p>
		{/if}
		{#if game && !game.guid}
			<p class="mt-4 text-sm text-muted-foreground">
				You're playing as a guest.
				<a class="font-semibold text-primary hover:underline" href={settingsHref()}>
					Sign in and link Steam
				</a>
				to earn XP and appear here.
			</p>
		{:else if game}
			<p class="mt-4 text-sm text-muted-foreground">
				Drivers with a private profile aren't listed.
			</p>
		{/if}
	</section>
</div>
