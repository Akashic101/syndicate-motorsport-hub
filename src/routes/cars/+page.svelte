<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { trackFilter, trackSearch } from '#lib/analytics.ts';
	import CarIcon from '@lucide/svelte/icons/car';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import * as NativeSelect from '#lib/components/ui/native-select/index.ts';
	import { day, number } from '#lib/format.ts';
	import { carHref, carsHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Car = (typeof data.cars)[number];

	// Filters start from the URL so a filtered list can be shared.
	const initial = page.url.searchParams;
	const param = (k: string) => initial.get(k) ?? '';
	let q = $state(param('q'));
	let category = $state(param('class'));
	let series = $state(param('series'));
	let brand = $state(param('brand'));
	let country = $state(param('country'));
	let drive = $state(param('drive'));
	let content = $state(param('content'));
	let usage = $state(param('usage'));
	let server = $state(param('server'));
	let sort = $state(param('sort') || 'name');

	const PAGE = 48;
	let shown = $state(PAGE);

	const filters = $derived({
		q: q.trim(),
		class: category,
		series,
		brand,
		country,
		drive,
		content,
		usage,
		server,
		sort: sort === 'name' ? '' : sort
	});
	const active = $derived(Object.entries(filters).some(([k, v]) => k !== 'sort' && v !== ''));

	$effect(() => {
		const url = carsHref(filters);
		if (url !== page.url.pathname + page.url.search) void replaceState(url, {});
	});
	// Back to the first page whenever the filters change.
	$effect(() => {
		void filters;
		shown = PAGE;
	});

	function reset() {
		q = category = series = brand = country = drive = content = usage = server = '';
	}

	const serverId = $derived(data.servers.find((s) => s.slug === server)?.id ?? null);

	function matches(c: Car, skip?: string): boolean {
		const needle = filters.q.toLowerCase();
		if (needle && !`${c.name} ${c.brand ?? ''} ${c.model}`.toLowerCase().includes(needle))
			return false;
		if (skip !== 'class' && category && c.class !== category) return false;
		if (skip !== 'series' && series && !c.series.includes(series)) return false;
		if (skip !== 'brand' && brand && c.brand !== brand) return false;
		if (skip !== 'country' && country && c.country !== country) return false;
		if (skip !== 'drive' && drive && c.drivetrain !== drive) return false;
		if (skip !== 'content' && content === 'default' && c.is_mod) return false;
		if (skip !== 'content' && content === 'mod' && !c.is_mod) return false;
		if (skip !== 'usage' && usage === 'driven' && c.sessions === 0) return false;
		if (skip !== 'usage' && usage === 'never' && c.sessions > 0) return false;
		if (skip !== 'server' && serverId !== null && !c.server_ids.includes(serverId)) return false;
		return true;
	}

	/** Options for one filter with counts, given all the *other* filters. */
	function options(field: string, values: (c: Car) => (string | null)[]) {
		const counts: Record<string, number> = {};
		for (const c of data.cars) {
			if (!matches(c, field)) continue;
			for (const v of values(c).filter((v, i, all) => v && all.indexOf(v) === i))
				counts[v!] = (counts[v!] ?? 0) + 1;
		}
		return Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]));
	}
	const classOptions = $derived(options('class', (c) => [c.class]));
	const seriesOptions = $derived(options('series', (c) => c.series));
	const brandOptions = $derived(options('brand', (c) => [c.brand]));
	const countryOptions = $derived(options('country', (c) => [c.country]));
	const driveOptions = $derived(options('drive', (c) => [c.drivetrain]));

	const nullsLast = (a: number | null, b: number | null, dir: 1 | -1) =>
		a === null ? (b === null ? 0 : 1) : b === null ? -1 : dir * (a - b);
	const SORTS: Record<string, { label: string; compare: (a: Car, b: Car) => number }> = {
		name: { label: 'Name', compare: () => 0 },
		driven: { label: 'Most driven', compare: (a, b) => b.laps - a.laps || b.sessions - a.sessions },
		recent: {
			label: 'Recently driven',
			compare: (a, b) => (b.last_date ?? '').localeCompare(a.last_date ?? '')
		},
		power: { label: 'Most power', compare: (a, b) => nullsLast(a.bhp, b.bhp, -1) },
		ratio: {
			label: 'Best power-to-weight',
			compare: (a, b) => nullsLast(a.pw_ratio, b.pw_ratio, 1)
		},
		light: { label: 'Lightest', compare: (a, b) => nullsLast(a.weight_kg, b.weight_kg, 1) },
		newest: { label: 'Newest', compare: (a, b) => nullsLast(a.year, b.year, -1) },
		oldest: { label: 'Oldest', compare: (a, b) => nullsLast(a.year, b.year, 1) }
	};

	const results = $derived(
		data.cars
			.filter((c) => matches(c))
			.toSorted((a, b) => (SORTS[sort] ?? SORTS.name).compare(a, b) || a.name.localeCompare(b.name))
	);
	const drivenCount = $derived(data.cars.filter((c) => c.sessions > 0).length);
</script>

<svelte:head><title>Cars · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Cars"
	description="All cars raced on the Syndicate Motorsport servers, with specs and lap records."
/>

<PageHeader
	title="Cars"
	description="{number(data.cars.length)} cars installed on our servers · {number(
		drivenCount
	)} driven so far"
/>

<div class="mb-3 flex flex-wrap items-center gap-2" onchange={(e) => trackFilter('cars', e)}>
	<div class="relative w-full max-w-sm">
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
		/>
		<Input
			type="search"
			class="pl-8"
			placeholder="Search name, brand or folder…"
			bind:value={q}
			oninput={() => trackSearch('cars', () => results.length)}
			aria-label="Search cars"
		/>
	</div>
	<NativeSelect.Root bind:value={sort} aria-label="Sort by">
		{#each Object.entries(SORTS) as [value, s] (value)}
			<NativeSelect.Option {value}>Sort: {s.label}</NativeSelect.Option>
		{/each}
	</NativeSelect.Root>
</div>

<div class="mb-4 flex flex-wrap items-center gap-2" onchange={(e) => trackFilter('cars', e)}>
	<NativeSelect.Root bind:value={category} size="sm" aria-label="Category">
		<NativeSelect.Option value="">All categories</NativeSelect.Option>
		{#each classOptions as [v, n] (v)}<NativeSelect.Option value={v}>
				{v} ({n})
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={series} size="sm" aria-label="Series">
		<NativeSelect.Option value="">All series</NativeSelect.Option>
		{#each seriesOptions as [v, n] (v)}<NativeSelect.Option value={v}>
				{v.slice(1)} ({n})
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={brand} size="sm" aria-label="Brand">
		<NativeSelect.Option value="">All brands</NativeSelect.Option>
		{#each brandOptions as [v, n] (v)}<NativeSelect.Option value={v}>
				{v} ({n})
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={country} size="sm" aria-label="Country">
		<NativeSelect.Option value="">All countries</NativeSelect.Option>
		{#each countryOptions as [v, n] (v)}<NativeSelect.Option value={v}>
				{v} ({n})
			</NativeSelect.Option>{/each}
	</NativeSelect.Root>
	<NativeSelect.Root bind:value={drive} size="sm" aria-label="Drivetrain">
		<NativeSelect.Option value="">Any drivetrain</NativeSelect.Option>
		{#each driveOptions as [v, n] (v)}<NativeSelect.Option value={v}>
				{v} ({n})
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
			data-umami-event-place="cars"
		>
			Reset
		</Button>{/if}
	<span class="ml-auto text-sm text-muted-foreground" aria-live="polite">
		{number(results.length)} cars
	</span>
</div>

{#if results.length === 0}
	<p class="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
		No cars match these filters.
	</p>
{:else}
	<ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
		{#each results.slice(0, shown) as c (c.model)}
			<li
				class="group relative overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/50"
			>
				<div class="aspect-video overflow-hidden bg-muted">
					{#if c.image_url}
						<img
							src={c.image_url}
							alt=""
							loading="lazy"
							decoding="async"
							class="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
						/>
					{:else}
						<div class="flex size-full items-center justify-center text-muted-foreground/40">
							<CarIcon class="size-10" />
						</div>
					{/if}
				</div>
				<div class="space-y-2 p-3">
					<div>
						<a href={carHref(c.model)} class="font-medium link after:absolute after:inset-0">
							{c.name}
						</a>
						<div class="text-xs text-muted-foreground">
							{[c.brand, c.year, c.country].filter(Boolean).join(' · ') || c.model}
						</div>
					</div>
					<div class="flex flex-wrap gap-1">
						{#if c.class}<Badge variant="secondary" class="capitalize">{c.class}</Badge>{/if}
						{#each c.series.slice(0, 2) as s (s)}<Badge variant="outline">
								{s.slice(1)}
							</Badge>{/each}
						{#if !c.is_mod}<Badge variant="outline" class="border-primary/40 text-primary">
								Default
							</Badge>{/if}
					</div>
					<div class="flex items-center justify-between text-xs text-muted-foreground num">
						<span>
							{[
								c.bhp ? `${number(c.bhp)} bhp` : null,
								c.weight_kg ? `${number(c.weight_kg)} kg` : null,
								c.drivetrain
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
						{#if c.sessions > 0}
							<span class="text-gain" title="Last driven {day(c.last_date)}">
								{number(c.sessions)} sessions
							</span>
						{:else}<span>Never driven</span>{/if}
					</div>
				</div>
			</li>
		{/each}
	</ul>
	{#if results.length > shown}
		<div class="mt-6 flex justify-center">
			<Button
				variant="outline"
				onclick={() => (shown += PAGE)}
				data-umami-event="show-more"
				data-umami-event-place="cars"
			>
				Show more ({number(results.length - shown)} left)
			</Button>
		</div>
	{/if}
{/if}
