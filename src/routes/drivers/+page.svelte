<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { untrack } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { trackSearch } from '#lib/analytics.ts';
	import { day, number } from '#lib/format.ts';
	import { compareHref, driverHref, driversHref } from '#lib/links.ts';
	import { byName, fold, initial } from '#lib/names.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'];
	const PAGE_SIZE = 100;

	// Start from the URL; afterwards the page keeps its own state (and mirrors it to the URL).
	let q = $state(untrack(() => data.q));
	let letter = $state(untrack(() => data.letter));
	let all = $state(untrack(() => data.all));
	let sort = $state<'name' | 'level'>(untrack(() => data.sort));
	let shown = $state(PAGE_SIZE);

	const sorted = $derived(
		[...data.drivers].sort((a, b) =>
			sort === 'level' ? b.xp - a.xp || byName(a.name, b.name) : byName(a.name, b.name)
		)
	);
	const pool = $derived(all ? sorted : sorted.filter((d) => (d.races ?? 0) > 0));
	const withRace = $derived(data.drivers.filter((d) => (d.races ?? 0) > 0).length);
	const available = $derived(new Set(pool.map((d) => initial(d.name))));

	const filtered = $derived.by(() => {
		const needle = fold(q.trim());
		return pool.filter(
			(d) =>
				(!letter || initial(d.name) === letter) &&
				(!needle || fold(d.name).includes(needle) || fold(d.nation).includes(needle))
		);
	});

	// Keep the URL shareable without reloading the page.
	$effect(() => {
		const url = driversHref({
			q: q.trim(),
			letter,
			all: all ? 1 : null,
			sort: sort === 'level' ? 'level' : null
		});
		if (url !== page.url.pathname + page.url.search) void replaceState(url, {});
	});

	function pickLetter(l: string) {
		letter = letter === l ? '' : l;
		shown = PAGE_SIZE;
	}
</script>

<svelte:head><title>Drivers · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Drivers"
	description="Every driver on the Syndicate Motorsport servers: levels, Elo, wins and podiums."
/>

<header class="mb-8 max-w-3xl">
	<p class="eyebrow text-primary">Community</p>
	<h1 class="mt-3 display text-4xl sm:text-5xl">The drivers</h1>
	<p class="mt-4 text-lg text-muted-foreground">
		{number(data.drivers.length)} drivers from {data.nations} nations have set a lap on our servers,
		{number(data.newThisYear)} of them new this year. Find anyone by name or nation; every profile builds
		itself from every session they drove.
	</p>
</header>

<form role="search" aria-label="Find a driver" class="mb-4" onsubmit={(e) => e.preventDefault()}>
	<label for="driver-search" class="sr-only">Search drivers or nations</label>
	<div class="relative max-w-2xl">
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
		/>
		<input
			id="driver-search"
			type="search"
			bind:value={q}
			oninput={() => {
				shown = PAGE_SIZE;
				trackSearch('drivers', () => filtered.length);
			}}
			placeholder="Search a driver or nation"
			autocomplete="off"
			class="h-14 w-full rounded-lg border border-input bg-card pr-4 pl-12 text-lg outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
		/>
	</div>
</form>

<nav aria-label="Jump to letter" class="mb-6">
	<ul class="flex flex-wrap gap-1">
		{#each LETTERS as l (l)}
			<li>
				<button
					data-umami-event="drivers-letter"
					data-umami-event-letter={l}
					type="button"
					class={[
						'grid size-9 place-items-center rounded-md text-sm font-bold',
						letter === l
							? 'bg-primary text-primary-foreground'
							: available.has(l)
								? 'hover:bg-secondary'
								: 'text-muted-foreground/40'
					]}
					aria-pressed={letter === l}
					disabled={!available.has(l) && letter !== l}
					onclick={() => pickLetter(l)}
				>
					{l}
				</button>
			</li>
		{/each}
	</ul>
</nav>

<div class="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
	<p aria-live="polite">
		{number(filtered.length)}
		{filtered.length === 1 ? 'driver' : 'drivers'}{letter
			? ` starting with ${letter}`
			: ''}{q.trim() ? ` matching “${q.trim()}”` : ''}
	</p>
	<div role="group" aria-label="Sort drivers" class="flex gap-1">
		{#each [['name', 'A–Z'], ['level', 'Level']] as const as [key, label] (key)}
			<button
				type="button"
				aria-pressed={sort === key}
				onclick={() => {
					sort = key;
					shown = PAGE_SIZE;
				}}
				data-umami-event="table-sort"
				data-umami-event-place="drivers"
				data-umami-event-column={key}
				class="min-h-9 rounded-md px-3 font-semibold hover:bg-secondary aria-pressed:bg-secondary aria-pressed:text-foreground"
			>
				{label}
			</button>
		{/each}
	</div>
	<div class="flex flex-wrap items-center gap-5">
		<label class="flex items-center gap-2">
			<input type="checkbox" bind:checked={all} class="size-4 accent-primary" />
			Include {number(data.drivers.length - withRace)} drivers without a race
		</label>
		<a class="font-semibold text-primary hover:underline" href={compareHref()}>
			Compare two drivers →
		</a>
	</div>
</div>

<div class="overflow-x-auto rounded-lg border bg-card">
	<table class="w-full text-sm">
		<thead>
			<tr class="text-left text-xs tracking-widest text-muted-foreground uppercase">
				<th class="px-4 py-3 font-bold">Driver</th>
				<th class="px-4 py-3 text-right font-bold">Level</th>
				<th class="px-4 py-3 font-bold">Nation</th>
				<th class="px-4 py-3 font-bold">Racing since</th>
				<th class="px-4 py-3 text-right font-bold">Races</th>
			</tr>
		</thead>
		<tbody>
			{#each filtered.slice(0, shown) as d (d.guid)}
				<tr class="border-t hover:bg-secondary/40">
					<td class="px-4 py-3">
						<a class="font-semibold hover:text-primary" href={driverHref(d.guid ?? '')}>{d.name}</a>
					</td>
					<td class="px-4 py-3 text-right num" title="{number(d.xp)} XP">{d.level}</td>
					<td class="px-4 py-3 text-muted-foreground">{d.nation ?? '–'}</td>
					<td class="px-4 py-3 text-muted-foreground num">{day(d.first_seen)}</td>
					<td class="px-4 py-3 text-right num">{number(d.races)}</td>
				</tr>
			{:else}
				<tr>
					<td colspan="5" class="px-4 py-12 text-center text-muted-foreground">
						No driver matches. Try another spelling, or include drivers without a race.
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

{#if filtered.length > shown}
	<button
		data-umami-event="show-more"
		data-umami-event-place="drivers"
		type="button"
		class="mt-4 min-h-11 rounded-md border border-input px-5 font-semibold hover:border-primary"
		onclick={() => (shown += PAGE_SIZE)}
	>
		Show {Math.min(PAGE_SIZE, filtered.length - shown)} more of {number(filtered.length - shown)}
	</button>
{/if}
