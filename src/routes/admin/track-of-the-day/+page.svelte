<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { adminHref, trackOfTheDayHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let busy = $state(false);
	let confirmBoard = $state('');
	let confirmAll = $state('');

	const players = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`;

	/** Sends the form without leaving the page, after `question` when there is one. */
	const send =
		(question?: string): SubmitFunction =>
		({ cancel }) => {
			if (question && !window.confirm(question)) return cancel();
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
				confirmBoard = confirmAll = '';
			};
		};
	const lost = $derived(
		data.plays.today ? ` ${players(data.plays.today)} will lose today's guesses.` : ''
	);

	const button =
		'inline-flex min-h-11 items-center justify-center rounded-md px-5 font-bold disabled:cursor-not-allowed disabled:opacity-50';
	const danger = [button, 'bg-destructive text-white hover:bg-destructive/90'];
	const field =
		'h-11 w-full rounded-md border border-input bg-background px-3 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring';
</script>

<svelte:head>
	<title>Track of the Day · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Track of the Day"
	description="Puzzle #{data.puzzle.number} today: {players(
		data.plays.today
	)} with Steam linked, {data.plays.finished} finished. Guests aren't counted."
	back={{ href: adminHref(), label: 'Admin' }}
>
	{#snippet actions()}
		<a href={trackOfTheDayHref()} class={[button, 'border hover:bg-secondary']}>Open the game</a>
	{/snippet}
</PageHeader>

{#if form?.message || form?.done}
	<p
		role={form.done ? 'status' : 'alert'}
		class={[
			'mb-6 flex gap-3 rounded-lg border p-4',
			form.done ? 'border-primary/50 bg-primary/10' : 'border-destructive/50 bg-destructive/10'
		]}
	>
		{#if form.done}<CircleCheckIcon class="mt-0.5 size-5 shrink-0 text-primary" />
		{:else}<CircleAlertIcon class="mt-0.5 size-5 shrink-0 text-destructive" />{/if}
		{form.done ?? form.message}
	</p>
{/if}

<div class="grid items-start gap-6 lg:grid-cols-2">
	<section aria-labelledby="change" class="rounded-lg border bg-card p-5">
		<h2 id="change" class="text-lg font-bold">Change today's track</h2>
		<p class="mt-1 text-sm text-muted-foreground">
			The number stays. Everyone starts today's puzzle again.
		</p>
		<details class="mt-3 text-sm">
			<summary class="cursor-pointer font-semibold">Show today's answer</summary>
			<p class="mt-1">{data.puzzle.name}, {data.puzzle.country}</p>
		</details>
		<form
			method="POST"
			action="?/change"
			class="mt-4 flex flex-wrap items-end gap-3"
			use:enhance={send(`Change today's track?${lost}`)}
		>
			<div class="min-w-0 flex-1 basis-56">
				<label for="circuit" class="mb-1 block text-sm font-bold">New track</label>
				<select id="circuit" name="circuit" class={field}>
					<option value="">Random</option>
					{#each data.circuits as c (c.id)}
						<option value={c.id}>{c.name} ({c.country})</option>
					{/each}
				</select>
			</div>
			<button
				disabled={busy}
				class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
			>
				Change track
			</button>
		</form>
	</section>

	<section aria-labelledby="round" class="rounded-lg border bg-card p-5">
		<h2 id="round" class="text-lg font-bold">Reset today's round</h2>
		<p class="mt-1 text-sm text-muted-foreground">
			Same track, same number. Today's guesses are deleted, so everyone can play it again. Older
			results stay.
		</p>
		<form
			method="POST"
			action="?/reset"
			class="mt-4"
			use:enhance={send(`Reset today's round?${lost}`)}
		>
			<input type="hidden" name="what" value="round" />
			<button disabled={busy} class={[button, 'border hover:bg-secondary']}>Reset round</button>
		</form>
	</section>

	<section aria-labelledby="board" class="rounded-lg border border-destructive/50 bg-card p-5">
		<h2 id="board" class="text-lg font-bold">Reset the leaderboard</h2>
		<p class="mt-1 text-sm text-muted-foreground">
			Deletes all {data.plays.total} results, with their points and streaks. Their XP goes with the next
			hourly update. The track and the number stay. This can't be undone.
		</p>
		<form
			method="POST"
			action="?/reset"
			class="mt-4 flex flex-wrap items-end gap-3"
			use:enhance={send()}
		>
			<input type="hidden" name="what" value="board" />
			<div class="min-w-0 flex-1 basis-40">
				<label for="confirm-board" class="mb-1 block text-sm font-bold">
					Type <code>reset</code> to confirm
				</label>
				<input
					id="confirm-board"
					name="confirm"
					bind:value={confirmBoard}
					autocomplete="off"
					class={field}
				/>
			</div>
			<button disabled={busy || confirmBoard !== 'reset'} class={danger}>Reset leaderboard</button>
		</form>
	</section>

	<section aria-labelledby="all" class="rounded-lg border border-destructive/50 bg-card p-5">
		<h2 id="all" class="text-lg font-bold">Start over at #1</h2>
		<p class="mt-1 text-sm text-muted-foreground">
			For the end of the beta: deletes every puzzle and all {data.plays.total} results, with their points,
			streaks and XP. Today becomes #1 with a new random track. This can't be undone.
		</p>
		<form
			method="POST"
			action="?/reset"
			class="mt-4 flex flex-wrap items-end gap-3"
			use:enhance={send()}
		>
			<input type="hidden" name="what" value="all" />
			<div class="min-w-0 flex-1 basis-40">
				<label for="confirm-all" class="mb-1 block text-sm font-bold">
					Type <code>reset</code> to confirm
				</label>
				<input
					id="confirm-all"
					name="confirm"
					bind:value={confirmAll}
					autocomplete="off"
					class={field}
				/>
			</div>
			<button disabled={busy || confirmAll !== 'reset'} class={danger}>Start over</button>
		</form>
	</section>
</div>
