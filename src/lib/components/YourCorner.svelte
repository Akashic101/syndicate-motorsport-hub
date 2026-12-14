<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import StarIcon from '@lucide/svelte/icons/star';
	import LocalTime from '#lib/components/LocalTime.svelte';
	import { ordinal, type Corner } from '#lib/corner.ts';
	import { day } from '#lib/format.ts';
	import { settingsHref, championshipHref, driverHref, sessionHref } from '#lib/links.ts';
	import { getTrackNames } from '#lib/tracks.ts';

	/** "Your corner": the signed-in driver's latest race, championships and next race. */
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());

	let corner = $state<Corner | null>(null);
	onMount(() => {
		void fetch(resolve('/settings/summary'), { cache: 'no-store' })
			.then((r) => (r.ok ? (r.json() as Promise<Corner>) : null))
			.then((c) => (corner = c))
			.catch(() => undefined);
	});

	const tile = 'rounded-lg border bg-card p-5';
	const label = 'eyebrow text-muted-foreground';
</script>

{#if corner?.signedIn}
	<section aria-labelledby="your-corner">
		<div class="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
			<h2 id="your-corner" class="eyebrow">Your corner</h2>
			<span aria-hidden="true" class="h-px min-w-8 flex-1 bg-border"></span>
			<span class="text-sm text-muted-foreground">Welcome back, {corner.name}</span>
		</div>

		{#if !corner.steamGuid}
			<p class={[tile, 'flex flex-wrap items-center gap-3']}>
				<span class="flex-1">
					Link your Steam account to see your races, championships and achievements here.
				</span>
				<a
					href={settingsHref()}
					class="inline-flex min-h-10 items-center rounded-md bg-primary px-4 font-bold text-primary-foreground hover:bg-primary/90"
				>
					Link Steam
				</a>
			</p>
		{:else}
			{@const c = corner}
			<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<li class={tile}>
					<p class={label}>Last race</p>
					{#if c.lastRace}
						{@const r = c.lastRace}
						<p class="mt-2 display text-3xl text-primary num">
							{r.position ? ordinal(r.position) : '–'}
							<span class="text-base text-muted-foreground">of {r.field}</span>
						</p>
						<p class="mt-1 text-sm">
							<a class="font-semibold hover:text-primary" href={sessionHref(r.server, r.file)}>
								{tracks.label(r.track, r.trackConfig)}
							</a>
							<span class="text-muted-foreground"> · {day(r.date)}</span>
						</p>
						{#if r.askToRate}
							<a
								href={sessionHref(r.server, r.file)}
								class="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
							>
								<StarIcon class="size-4" />Rate this race
							</a>
						{/if}
					{:else}
						<p class="mt-2 text-sm text-muted-foreground">No race yet. See you on the grid!</p>
					{/if}
				</li>

				<li class={tile}>
					<p class={label}>Championships</p>
					{#if c.championships.length}
						<ul class="mt-2 space-y-2">
							{#each c.championships.slice(0, 3) as ch (ch.slug)}
								<li>
									<a class="block hover:text-primary" href={championshipHref(ch.slug)}>
										<span class="display text-xl num">{ordinal(ch.standing)}</span>
										<span class="text-sm text-muted-foreground">
											of {ch.drivers} · {ch.points} pts
										</span>
										<span class="block truncate text-sm font-semibold">{ch.name}</span>
									</a>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="mt-2 text-sm text-muted-foreground">
							Not in a running championship. Sign-ups are announced on Discord.
						</p>
					{/if}
				</li>

				<li class={tile}>
					<p class={label}>Next race</p>
					{#if c.next}
						<p class="mt-2 font-bold text-primary num">
							<LocalTime iso={c.next.startsAt} />
						</p>
						<p class="mt-1 text-sm font-semibold">
							{#if c.next.championship}<a
									class="hover:text-primary"
									href={championshipHref(c.next.championship)}
								>
									{c.next.title}
								</a>{:else if c.next.url}<a
									data-umami-event="calendar-event-link"
									data-umami-event-place="your-corner"
									class="hover:text-primary"
									href={c.next.url}
									rel="external noopener"
								>
									{c.next.title}
								</a>{:else}{c.next.title}{/if}
						</p>
					{:else}
						<p class="mt-2 text-sm text-muted-foreground">Nothing on the calendar yet.</p>
					{/if}
				</li>

				<li class={tile}>
					<p class={label}>You</p>
					{#if c.stats}
						<p class="mt-2 text-sm">
							<a class="font-semibold hover:text-primary" href={driverHref(c.steamGuid)}>
								<span class="display text-xl num">{c.stats.races}</span> races ·
								<span class="num">{c.stats.wins}</span> wins ·
								<span class="num">{c.stats.podiums}</span> podiums
							</a>
						</p>
					{/if}
					{#if c.rating}
						<p class="mt-1 text-sm text-muted-foreground">
							ELO <span class="font-semibold text-foreground num">{c.rating.elo}</span> · licence {c
								.rating.license}{#if c.rating.safety}
								· safety {c.rating.safety}{/if}
						</p>
					{/if}
					{#if c.achievement}
						<p class="mt-3 flex items-center gap-2 text-sm">
							{#if c.achievement.icon}<img
									src={c.achievement.icon}
									alt=""
									width="28"
									height="28"
									class="size-7 rounded"
								/>{/if}
							<span>
								Latest: <strong>{c.achievement.name}</strong>
								<span class="text-muted-foreground">· {day(c.achievement.unlockedAt)}</span>
							</span>
						</p>
					{/if}
				</li>
			</ul>
		{/if}
	</section>
{/if}
