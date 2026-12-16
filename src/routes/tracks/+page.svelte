<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import MapIcon from '@lucide/svelte/icons/map';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { replaceState } from '$app/navigation';
	import { trackFilter, trackSearch } from '#lib/analytics.ts';
	import { page } from '$app/state';
	import EmptyRow from '#lib/components/EmptyRow.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import TableCard from '#lib/components/TableCard.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import * as NativeSelect from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { day, number } from '#lib/format.ts';
	import { trackHref, tracksHref } from '#lib/links.ts';
	import { yearLabel } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Row = (typeof data.tracks)[number];
	type SortKey =
		| 'name'
		| 'year'
		| 'layout'
		| 'country'
		| 'length_m'
		| 'sessions'
		| 'races'
		| 'laps'
		| 'last_date';

	// Filters start from the URL so a filtered list can be shared.
	const initial = page.url.searchParams;
	const param = (k: string) => initial.get(k) ?? '';
	let q = $state(param('q'));
	let era = $state(param('era') || 'all');
	let country = $state(param('country'));
	let length = $state(param('length'));
	let content = $state(param('content'));
	let usage = $state(param('usage'));
	let server = $state(param('server'));
	let sortKey = $state<SortKey>((param('sort') as SortKey) || 'name');
	let ascending = $state(param('dir') !== 'desc');

	const PAGE = 100;
	let shown = $state(PAGE);

	const filters = $derived({
		q: q.trim(),
		era: era === 'all' ? '' : era,
		country,
		length,
		content,
		usage,
		server,
		sort: sortKey === 'name' ? '' : sortKey,
		dir: ascending ? '' : 'desc'
	});
	const active = $derived(
		[filters.q, filters.era, country, length, content, usage, server].some((v) => v !== '')
	);
	$effect(() => {
		const url = tracksHref(filters);
		if (url !== page.url.pathname + page.url.search) void replaceState(url, {});
	});
	$effect(() => {
		void filters;
		shown = PAGE;
	});

	function reset() {
		q = country = length = content = usage = server = '';
		era = 'all';
	}

	const decadeOf = (t: Row) => (t.year === null ? null : Math.floor(t.year / 10) * 10);
	const serverId = $derived(data.servers.find((s) => s.slug === server)?.id ?? null);

	const LENGTHS: Record<string, { label: string; test: (m: number) => boolean }> = {
		short: { label: 'Short (under 3 km)', test: (m) => m < 3000 },
		medium: { label: 'Medium (3–5 km)', test: (m) => m >= 3000 && m < 5000 },
		long: { label: 'Long (5–7 km)', test: (m) => m >= 5000 && m < 7000 },
		epic: { label: 'Epic (7 km and more)', test: (m) => m >= 7000 }
	};

	function matches(t: Row, skip?: string): boolean {
		if (skip !== 'era') {
			if (era === 'none' && t.year !== null) return false;
			if (era !== 'all' && era !== 'none' && String(decadeOf(t)) !== era) return false;
		}
		if (skip !== 'country' && country && t.country !== country) return false;
		if (skip !== 'length' && length) {
			if (t.length_m === null || !LENGTHS[length]?.test(t.length_m)) return false;
		}
		if (skip !== 'content' && content === 'default' && t.is_mod) return false;
		if (skip !== 'content' && content === 'mod' && !t.is_mod) return false;
		if (skip !== 'usage' && usage === 'driven' && t.sessions === 0) return false;
		if (skip !== 'usage' && usage === 'never' && t.sessions > 0) return false;
		if (skip !== 'server' && serverId !== null && !t.server_ids.includes(serverId)) return false;
		const needle = filters.q.toLowerCase();
		if (!needle) return true;
		return [t.name, t.layout, t.country, yearLabel(t.year, t.decade), t.track_name, t.track_config]
			.join(' ')
			.toLowerCase()
			.includes(needle);
	}

	const eras = $derived.by(() => {
		const pool = data.tracks.filter((t) => matches(t, 'era'));
		const decades = [...new Set(pool.map(decadeOf).filter((d) => d !== null))].sort();
		return [
			{ value: 'all', label: 'All years' },
			...decades.map((d) => ({
				value: String(d),
				label: `${d}s (${pool.filter((t) => decadeOf(t) === d).length})`
			})),
			{ value: 'none', label: `No year (${pool.filter((t) => t.year === null).length})` }
		];
	});
	const countries = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const t of data.tracks)
			if (t.country && matches(t, 'country')) counts[t.country] = (counts[t.country] ?? 0) + 1;
		return Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]));
	});

	function compare(a: Row, b: Row): number {
		const va = a[sortKey];
		const vb = b[sortKey];
		// Empty values always last.
		if (va === null || va === '') return vb === null || vb === '' ? 0 : 1;
		if (vb === null || vb === '') return -1;
		const c =
			typeof va === 'number' && typeof vb === 'number'
				? va - vb
				: String(va).localeCompare(String(vb));
		return ascending ? c : -c;
	}

	const rows = $derived(
		data.tracks
			.filter((t) => matches(t))
			.toSorted(
				(a, b) =>
					compare(a, b) ||
					a.name.localeCompare(b.name) ||
					(a.year ?? 0) - (b.year ?? 0) ||
					(a.layout ?? '').localeCompare(b.layout ?? '')
			)
	);

	function sortBy(key: SortKey) {
		if (sortKey === key) ascending = !ascending;
		else {
			sortKey = key;
			ascending = ['name', 'layout', 'year', 'country'].includes(key);
		}
	}

	const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
		{ key: 'name', label: 'Circuit' },
		{ key: 'year', label: 'Year' },
		{ key: 'layout', label: 'Layout' },
		{ key: 'country', label: 'Country' },
		{ key: 'length_m', label: 'Length', numeric: true },
		{ key: 'sessions', label: 'Sessions', numeric: true },
		{ key: 'laps', label: 'Laps', numeric: true },
		{ key: 'last_date', label: 'Last used', numeric: true }
	];
	const circuits = $derived(new Set(data.tracks.map((t) => t.track_name)).size);
	const drivenCount = $derived(data.tracks.filter((t) => t.sessions > 0).length);
</script>

<svelte:head><title>Tracks · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Tracks"
	description="All tracks raced on the Syndicate Motorsport servers, with lap records and results."
/>

<PageHeader
	title="Tracks"
	description="{number(circuits)} circuits · {number(data.tracks.length)} layouts · {number(
		drivenCount
	)} driven so far"
/>

<div class="mb-3 flex flex-wrap gap-2">
	<div class="relative w-full max-w-sm">
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
		/>
		<Input
			type="search"
			class="pl-8"
			placeholder="Filter by circuit, layout, country or year…"
			bind:value={q}
			oninput={() => trackSearch('tracks', () => rows.length)}
			aria-label="Filter tracks"
		/>
	</div>
</div>
<div class="mb-4 flex flex-wrap items-center gap-2" onchange={(e) => trackFilter('tracks', e)}>
	<NativeSelect.Root bind:value={era} size="sm" aria-label="Era">
		{#each eras as e (e.value)}
			<NativeSelect.Option value={e.value}>{e.label}</NativeSelect.Option>
		{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={country} size="sm" aria-label="Country">
		<NativeSelect.Option value="">All countries</NativeSelect.Option>
		{#each countries as [c, n] (c)}<NativeSelect.Option value={c}>
				{c} ({n})
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={length} size="sm" aria-label="Length">
		<NativeSelect.Option value="">Any length</NativeSelect.Option>
		{#each Object.entries(LENGTHS) as [v, l] (v)}<NativeSelect.Option value={v}>
				{l.label}
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={content} size="sm" aria-label="Content">
		<NativeSelect.Option value="">Default &amp; mods</NativeSelect.Option>
		<NativeSelect.Option value="default">Default (Kunos)</NativeSelect.Option>
		<NativeSelect.Option value="mod">Mods only</NativeSelect.Option>
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={usage} size="sm" aria-label="Driven on our servers">
		<NativeSelect.Option value="">Driven or not</NativeSelect.Option>
		<NativeSelect.Option value="driven">Driven</NativeSelect.Option>
		<NativeSelect.Option value="never">Never driven</NativeSelect.Option>
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={server} size="sm" aria-label="Server">
		<NativeSelect.Option value="">All servers</NativeSelect.Option>
		{#each data.servers as s (s.slug)}<NativeSelect.Option value={s.slug}>
				{s.name}
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	{#if active}<Button
			variant="ghost"
			size="sm"
			onclick={reset}
			data-umami-event="filters-reset"
			data-umami-event-place="tracks"
		>
			Reset
		</Button>{/if}
	<span class="ml-auto text-sm text-muted-foreground" aria-live="polite">
		{number(rows.length)} layouts
	</span>
</div>

<TableCard>
	<Table.Header>
		<Table.Row>
			<Table.Head class="w-24"><span class="sr-only">Preview</span></Table.Head>
			{#each columns as c (c.key)}
				<Table.Head
					class={c.numeric ? 'text-right' : ''}
					aria-sort={sortKey === c.key ? (ascending ? 'ascending' : 'descending') : undefined}
				>
					<button
						class={sortKey === c.key
							? 'text-foreground'
							: 'text-muted-foreground hover:text-foreground'}
						onclick={() => sortBy(c.key)}
						data-umami-event="table-sort"
						data-umami-event-place="tracks"
						data-umami-event-column={c.key}
					>
						{c.label}{sortKey === c.key ? (ascending ? ' ↑' : ' ↓') : ''}
					</button>
				</Table.Head>
			{/each}
		</Table.Row>
	</Table.Header>
	<Table.Body>
		{#each rows.slice(0, shown) as t (`${t.track_name}|${t.track_config}`)}
			<Table.Row>
				<Table.Cell class="py-1.5">
					<div class="h-12 w-20 overflow-hidden rounded bg-muted">
						{#if t.preview_url}
							<img
								src={t.preview_url}
								alt=""
								loading="lazy"
								decoding="async"
								class="size-full object-cover"
							/>
						{:else}
							<div class="flex size-full items-center justify-center text-muted-foreground/40">
								<MapIcon class="size-5" />
							</div>
						{/if}
					</div>
				</Table.Cell>
				<Table.Cell>
					<a class="font-medium link" href={trackHref(t.track_name, { config: t.track_config })}>
						{t.name}
					</a>
					<div class="flex items-center gap-1.5">
						<span class="font-mono text-[11px] text-muted-foreground/70">
							{t.track_name}{t.track_config ? ` / ${t.track_config}` : ''}
						</span>
						{#if !t.is_mod}<Badge
								variant="outline"
								class="h-4 border-primary/40 px-1 text-[10px] text-primary"
							>
								Default
							</Badge>{/if}
						{#if !t.installed}<Badge variant="outline" class="h-4 px-1 text-[10px]">
								Removed
							</Badge>{/if}
					</div>
				</Table.Cell>
				<Table.Cell class="num">{yearLabel(t.year, t.decade) || '–'}</Table.Cell>
				<Table.Cell class="text-muted-foreground">{t.layout ?? '–'}</Table.Cell>
				<Table.Cell class="text-muted-foreground">{t.country ?? '–'}</Table.Cell>
				<Table.Cell class="text-right num">
					{t.length_m ? `${(t.length_m / 1000).toFixed(2)} km` : '–'}
				</Table.Cell>
				<Table.Cell class="text-right num">{t.sessions ? number(t.sessions) : '–'}</Table.Cell>
				<Table.Cell class="text-right num">{t.laps ? number(t.laps) : '–'}</Table.Cell>
				<Table.Cell class="text-right text-muted-foreground num">
					{t.last_date ? day(t.last_date) : 'Never'}
				</Table.Cell>
			</Table.Row>
		{:else}
			<EmptyRow colspan={9} text="No tracks match these filters." />
		{/each}
	</Table.Body>
</TableCard>
{#if rows.length > shown}
	<div class="mt-6 flex justify-center">
		<Button
			variant="outline"
			onclick={() => (shown += PAGE)}
			data-umami-event="show-more"
			data-umami-event-place="tracks"
		>
			Show more ({number(rows.length - shown)} left)
		</Button>
	</div>
{/if}
