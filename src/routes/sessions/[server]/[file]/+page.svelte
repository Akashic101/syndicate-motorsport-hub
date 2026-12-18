<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { sessionOg } from '#lib/og.ts';
	import { track as trackEvent, trackFilter } from '#lib/analytics.ts';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import PlayIcon from '@lucide/svelte/icons/play';
	import XIcon from '@lucide/svelte/icons/x';
	import { SvelteSet } from 'svelte/reactivity';
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import { Input } from '#lib/components/ui/input/index.ts';
	import * as NativeSelect from '#lib/components/ui/native-select/index.ts';
	import EmptyRow from '#lib/components/EmptyRow.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import TableCard from '#lib/components/TableCard.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { carHref, driverHref, resultsHref, trackHref } from '#lib/links.ts';
	import { teamKey } from '#lib/teams.ts';
	import type { ChartLap } from '#lib/chart.ts';
	import LapChart from '#lib/components/LapChart.svelte';
	import SessionBadge from '#lib/components/SessionBadge.svelte';
	import RaceRatings from '#lib/components/RaceRatings.svelte';
	import { dateTime, lapTime, number, raceTime, sector } from '#lib/format.ts';
	import { consistencyByDriver } from '#lib/consistency.ts';
	import { getTrackNames, yearLabel } from '#lib/tracks.ts';
	import { getCarNames } from '#lib/cars.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const getCars = getCarNames();
	const carNames = $derived(getCars());

	// Incidents whose replay GIF is expanded inline (by event index).
	const openReplays = new SvelteSet<number>();
	const failedReplays = new SvelteSet<number>();
	function toggleReplay(idx: number) {
		if (openReplays.has(idx)) openReplays.delete(idx);
		else openReplays.add(idx);
	}
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());
	const track = $derived(tracks.get(data.session.track_name, data.session.track_config));

	const s = $derived(data.session);
	const isRace = $derived(s.type === 'RACE');
	const key = (guid: string | null, carId: number | null) => `${guid ?? ''}|${carId ?? ''}`;

	const fastestLap = $derived(
		Math.min(...data.results.map((r) => r.best_lap_ms ?? Infinity).filter(Number.isFinite))
	);
	const leader = $derived(data.results[0]);

	// As simresults.net calculates it: per driver name, from the laps in file order.
	const consistency = $derived(consistencyByDriver(data.laps));
	const bestConsistency = $derived(
		Math.max(...[...consistency.values()].map((c) => c.percent ?? -Infinity))
	);

	const nations = $derived(new Map(data.cars.map((c) => [c.driver_guid, c.driver_nation])));
	// Team per entry: by driver + car, falling back to the driver's first entry.
	const teams = $derived.by(() => {
		const withTeam = data.cars.flatMap((c) => {
			const team = c.driver_team?.trim();
			return team && c.driver_guid && teamKey(team) !== null
				? [{ ...c, team, guid: c.driver_guid }]
				: [];
		});
		return {
			byCar: new Map(withTeam.map((c) => [key(c.guid, c.car_id), c.team])),
			// Reversed so the driver's first entry wins.
			byDriver: new Map(withTeam.toReversed().map((c) => [c.guid, c.team]))
		};
	});
	function teamOf(guid: string | null, carId: number | null): string | null {
		if (!guid) return null;
		return teams.byCar.get(key(guid, carId)) ?? teams.byDriver.get(guid) ?? null;
	}

	function gapText(r: (typeof data.results)[number]): string {
		if (isRace) {
			if (r.position === 1 || !leader) return raceTime(r.total_time_ms);
			if (r.num_laps === 0) return 'DNS';
			if (r.num_laps < leader.num_laps) {
				const down = leader.num_laps - r.num_laps;
				return `+${down} lap${down > 1 ? 's' : ''}`;
			}
			if (r.total_time_ms && leader.total_time_ms)
				return `+${lapTime(r.total_time_ms - leader.total_time_ms)}`;
			return '–';
		}
		if (r.best_lap_ms === null) return '–';
		if (r.best_lap_ms === fastestLap) return lapTime(r.best_lap_ms);
		return `+${lapTime(r.best_lap_ms - fastestLap)}`;
	}

	const chartLaps: ChartLap[] = $derived(
		data.laps.map((l) => ({
			key: key(l.driver_guid, l.car_id),
			name: l.driver_name ?? '?',
			lap: l.lap_number,
			ms: l.lap_time_ms,
			cuts: l.cuts
		}))
	);

	let picked = $state<string | null>(null);
	const selected = $derived(
		picked ?? (leader ? key(leader.driver_guid, leader.car_id) : (chartLaps[0]?.key ?? null))
	);
	const selectedLaps = $derived(data.laps.filter((l) => key(l.driver_guid, l.car_id) === selected));
	const selectedName = $derived(selectedLaps[0]?.driver_name ?? '');

	// Best sectors: overall (purple) and for the selected driver (accent), clean laps only.
	function bestSectors(laps: typeof data.laps) {
		const best: number[] = [];
		for (const l of laps) {
			if (l.cuts > 0) continue;
			l.sectors_ms?.forEach((v, i) => {
				if (v > 0 && (best[i] === undefined || v < best[i])) best[i] = v;
			});
		}
		return best;
	}
	const overallBestSectors = $derived(bestSectors(data.laps));
	const myBestSectors = $derived(bestSectors(selectedLaps));
	const myBestLap = $derived(
		Math.min(...selectedLaps.filter((l) => l.cuts === 0).map((l) => l.lap_time_ms))
	);
	const sectorCount = $derived(Math.max(0, ...data.laps.map((l) => l.sectors_ms?.length ?? 0)));

	const weather = $derived.by(() => {
		const w = data.laps.filter((l) => l.ambient_temp !== null);
		if (w.length === 0) return null;
		const range = (vals: number[]) => {
			const min = Math.min(...vals);
			const max = Math.max(...vals);
			return min === max ? `${min}` : `${min}–${max}`;
		};
		return {
			ambient: range(w.map((l) => l.ambient_temp!)),
			road: range(w.map((l) => l.road_temp!)),
			grip: range(w.map((l) => Math.round(l.grip! * 1000) / 10))
		};
	});

	const collisions = $derived(data.events.filter((e) => e.type === 'COLLISION_WITH_CAR'));

	// Incident filters and sorting (all client-side: a session has at most a few hundred events).
	let typeFilter = $state<'' | 'car' | 'env'>('');
	let driverFilter = $state('');
	let withFilter = $state('');
	let impactMin = $state<number | null>(null);
	let impactMax = $state<number | null>(null);
	let impactSort = $state<'none' | 'desc' | 'asc'>('none');
	const distinct = (names: (string | null)[]) =>
		[...new Set(names.filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b));
	const eventDrivers = $derived(distinct(data.events.map((e) => e.driver_name)));
	const eventOthers = $derived(distinct(data.events.map((e) => e.other_driver_name)));
	const filtersActive = $derived(
		typeFilter !== '' ||
			driverFilter !== '' ||
			withFilter !== '' ||
			impactMin !== null ||
			impactMax !== null
	);
	const shownEvents = $derived.by(() => {
		const rows = data.events.filter((e) => {
			const isCar = e.type === 'COLLISION_WITH_CAR';
			if (typeFilter === 'car' && !isCar) return false;
			if (typeFilter === 'env' && isCar) return false;
			if (driverFilter && e.driver_name !== driverFilter) return false;
			if (withFilter && e.other_driver_name !== withFilter) return false;
			if (impactMin !== null && (e.impact_speed ?? -Infinity) < impactMin) return false;
			if (impactMax !== null && (e.impact_speed ?? Infinity) > impactMax) return false;
			return true;
		});
		if (impactSort === 'none') return rows;
		const dir = impactSort === 'asc' ? 1 : -1;
		// Unknown impact always last.
		return rows.toSorted(
			(a, b) =>
				(a.impact_speed === null ? 1 : 0) - (b.impact_speed === null ? 1 : 0) ||
				dir * ((a.impact_speed ?? 0) - (b.impact_speed ?? 0))
		);
	});
	function cycleImpactSort() {
		impactSort = impactSort === 'none' ? 'desc' : impactSort === 'desc' ? 'asc' : 'none';
	}
	function resetIncidentFilters() {
		typeFilter = '';
		driverFilter = '';
		withFilter = '';
		impactMin = null;
		impactMax = null;
	}
	const simresultsUrl = $derived(`https://simresults.net/remote?result=${data.sourceUrl}`);

	const hasXp = $derived(Object.keys(data.xp).length > 0);
	const XP_PARTS: Record<string, string> = {
		finish: 'finish',
		minutes: 'time driven',
		beaten: 'drivers beaten',
		podium: 'podium',
		fastest_lap: 'fastest lap',
		clean: 'clean race',
		pole: 'pole'
	};
	/** "100 finish · 50 time driven · …" for the tooltip on the XP cell. */
	function xpBreakdown(detail: Record<string, number | boolean>): string {
		return Object.entries(XP_PARTS)
			.filter(([k]) => typeof detail[k] === 'number')
			.map(([k, label]) => `${String(detail[k])} ${label}`)
			.join(' · ');
	}
</script>

<svelte:head>
	<title
		>{tracks.label(s.track_name, s.track_config)} · {s.event_name || s.type} · Syndicate Motorsport</title
	>
</svelte:head>
<Seo
	title="{tracks.label(s.track_name, s.track_config)} · {s.event_name || s.type}"
	description="Results from {s.server.name}, {dateTime(s.date)}."
	image={sessionOg(s.server.slug, s.file_name)}
/>

<PageHeader back={{ href: resultsHref(), label: 'Results' }}>
	{#snippet eyebrow()}
		<SessionBadge type={s.type} variant={s.variant} />
		<span class="text-sm text-muted-foreground">{dateTime(s.date)}</span>
		<Badge variant="outline" class="text-muted-foreground">{s.server.name}</Badge>
	{/snippet}
	{#snippet title()}
		<a
			class="transition-colors hover:text-brand"
			href={trackHref(s.track_name, { config: s.track_config })}
		>
			{track.name}
		</a>
		{#if track.year}<span class="ml-1 font-normal text-muted-foreground">
				{yearLabel(track.year, track.decade)}
			</span>{/if}
	{/snippet}
	{#snippet description()}
		{[track.layout ? `Layout: ${track.layout}` : null, s.event_name || null]
			.filter(Boolean)
			.join(' · ')}
		{#if data.alsoOn.length}<span class="block text-xs">Also on {data.alsoOn.join(', ')}</span>{/if}
	{/snippet}
	{#snippet actions()}
		<Button
			variant="outline"
			size="sm"
			href={simresultsUrl}
			data-umami-event="session-external"
			data-umami-event-target="simresults"
			target="_blank"
			rel="external noopener"
		>
			Simresults<ExternalLinkIcon />
		</Button>
		<Button
			variant="outline"
			size="sm"
			href={data.sourceUrl}
			data-umami-event="session-external"
			data-umami-event-target="raw-json"
			target="_blank"
			rel="external noopener"
		>
			Raw JSON<ExternalLinkIcon />
		</Button>
	{/snippet}
</PageHeader>

<section class="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<StatCard label="Drivers" value={s.driver_count} />
	<StatCard label="Laps" value={number(s.lap_count)} />
	<StatCard label="Fastest lap" value={Number.isFinite(fastestLap) ? lapTime(fastestLap) : '–'} />
	{#if weather}
		<StatCard
			label="Air / track"
			value="{weather.ambient}° / {weather.road}°"
			hint="Grip {weather.grip}%"
		/>
	{:else}
		<StatCard label="Car contacts" value={collisions.length} />
	{/if}
</section>

<section class="mb-10">
	<h2 class="mb-3 text-lg font-semibold tracking-tight">Classification</h2>
	{#if data.results.length === 0}
		<Card.Root>
			<Card.Content class="text-muted-foreground">This session has no classification.</Card.Content>
		</Card.Root>
	{:else}
		<TableCard>
			<Table.Header>
				<Table.Row>
					<Table.Head class="w-12">Pos</Table.Head>
					<Table.Head>Driver</Table.Head>
					<Table.Head>Team</Table.Head>
					<Table.Head>Car</Table.Head>
					<Table.Head class="text-right">Laps</Table.Head>
					<Table.Head class="text-right">{isRace ? 'Time / gap' : 'Gap'}</Table.Head>
					<Table.Head class="text-right">Best lap</Table.Head>
					<Table.Head class="text-right">Consistency</Table.Head>
					{#if isRace}<Table.Head class="text-right">Grid</Table.Head>{/if}
					{#if hasXp}<Table.Head class="text-right">XP</Table.Head>{/if}
					<Table.Head>Notes</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.results as r (r.position)}
					{@const k = key(r.driver_guid, r.car_id)}
					{@const team = teamOf(r.driver_guid, r.car_id)}
					{@const cons = r.driver_name ? consistency.get(r.driver_name) : undefined}
					<Table.Row
						class="cursor-pointer {k === selected ? 'bg-primary/10 hover:bg-primary/15' : ''}"
						onclick={() => {
							if (picked !== k) trackEvent('session-pick-driver');
							picked = k;
						}}
					>
						<Table.Cell class="font-semibold num">{r.position}</Table.Cell>
						<Table.Cell>
							{#if r.driver_guid}
								<a
									class="font-medium link"
									href={driverHref(r.driver_guid)}
									onclick={(e) => e.stopPropagation()}
								>
									{r.driver_name}
								</a>
							{:else}{r.driver_name ?? '–'}{/if}
							{#if nations.get(r.driver_guid)}<span class="ml-1 text-xs text-muted-foreground">
									{nations.get(r.driver_guid)}
								</span>{/if}
						</Table.Cell>
						<Table.Cell class="max-w-48 truncate text-muted-foreground">
							{#if team && teamKey(team)}{team}{/if}
						</Table.Cell>
						<Table.Cell class="text-muted-foreground">
							{#if carNames.has(r.car_model)}<a class="link" href={carHref(r.car_model ?? '')}>
									{carNames.get(r.car_model)}
								</a>{:else}{carNames.get(r.car_model)}{/if}
						</Table.Cell>
						<Table.Cell class="text-right num">{r.num_laps}</Table.Cell>
						<Table.Cell class="text-right num">{gapText(r)}</Table.Cell>
						<Table.Cell
							class="text-right num {r.best_lap_ms === fastestLap
								? 'font-semibold text-fastest'
								: ''}"
						>
							{lapTime(r.best_lap_ms)}
						</Table.Cell>
						<Table.Cell
							class="text-right num {cons?.percent === bestConsistency
								? 'font-semibold text-foreground'
								: 'text-muted-foreground'}"
							title={cons
								? `Average lap ${cons.seconds.toFixed(4)} s slower than the best lap`
								: undefined}
						>
							{cons?.percent != null ? `${cons.percent.toFixed(2)}%` : '–'}
						</Table.Cell>
						{#if isRace}
							<Table.Cell class="text-right text-muted-foreground num">
								{r.grid_position ?? '–'}
								{#if r.grid_position && r.num_laps > 0 && r.grid_position !== r.position}
									{@const delta = r.grid_position - r.position}
									<span class="ml-1 text-xs {delta > 0 ? 'text-gain' : 'text-loss'}">
										{delta > 0 ? '▲' : '▼'}{Math.abs(delta)}
									</span>
								{/if}
							</Table.Cell>
						{/if}
						{#if hasXp}
							{@const earned = r.driver_guid ? data.xp[r.driver_guid] : undefined}
							<Table.Cell
								class="text-right font-semibold text-primary num"
								title={earned ? xpBreakdown(earned.detail) : undefined}
							>
								{earned ? `+${earned.xp}` : ''}
							</Table.Cell>
						{/if}
						<Table.Cell class="text-xs">
							{#if r.disqualified}<Badge variant="destructive">DSQ</Badge>{/if}
							{#if r.penalty_time_ms > 0}<span class="text-muted-foreground">
									+{r.penalty_time_ms / 1000}s penalty
								</span>{/if}
							{#if r.lap_penalty > 0}<span class="text-muted-foreground">
									{r.lap_penalty} lap penalty
								</span>{/if}
						</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</TableCard>
		<p class="mt-2 text-xs text-muted-foreground">
			<span class="text-fastest">●</span> fastest lap of the session. Consistency compares a driver's
			average lap with their best, as on simresults.net: the first lap, laps with cuts and laps 21 s or
			more off their best are left out. Click a row to show that driver's laps below.
		</p>
	{/if}
</section>

{#if data.ratings}
	<RaceRatings ratings={data.ratings} server={s.server.slug} file={s.file_name} />
{/if}

{#if data.laps.length > 0}
	<section class="mb-10">
		<h2 class="mb-3 text-lg font-semibold tracking-tight">Lap times</h2>
		<Card.Root>
			<Card.Content>
				<LapChart laps={chartLaps} {selected} onselect={(k: string) => (picked = k)} />
			</Card.Content>
		</Card.Root>
	</section>

	<section class="mb-10">
		<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
			<h2 class="text-lg font-semibold tracking-tight">Laps · {selectedName}</h2>
			<p class="text-xs text-muted-foreground">
				<span class="text-fastest">●</span> session best · <span class="text-brand">●</span> personal
				best · laps with cuts are dimmed and excluded from bests
			</p>
		</div>
		<TableCard>
			<Table.Header>
				<Table.Row>
					<Table.Head class="w-14">Lap</Table.Head>
					<Table.Head class="text-right">Time</Table.Head>
					{#each Array.from({ length: sectorCount }, (_, i) => i) as i (i)}
						<Table.Head class="text-right">S{i + 1}</Table.Head>
					{/each}
					<Table.Head class="text-right">Cuts</Table.Head>
					<Table.Head>Tyre</Table.Head>
					{#if weather}<Table.Head class="text-right">Grip</Table.Head>{/if}
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each selectedLaps as l (l.idx)}
					<Table.Row class={l.cuts > 0 ? 'text-muted-foreground/60' : ''}>
						<Table.Cell class="num">{l.lap_number}</Table.Cell>
						<Table.Cell
							class="text-right num {l.cuts === 0 && l.lap_time_ms === fastestLap
								? 'font-semibold text-fastest'
								: l.cuts === 0 && l.lap_time_ms === myBestLap
									? 'font-semibold text-brand'
									: ''}"
						>
							{lapTime(l.lap_time_ms)}
						</Table.Cell>
						{#each Array.from({ length: sectorCount }, (_, i) => i) as i (i)}
							{@const v = l.sectors_ms?.[i]}
							<Table.Cell
								class="text-right num {l.cuts === 0 && v === overallBestSectors[i]
									? 'text-fastest'
									: l.cuts === 0 && v === myBestSectors[i]
										? 'text-brand'
										: ''}"
							>
								{sector(v)}
							</Table.Cell>
						{/each}
						<Table.Cell class="text-right num">{l.cuts || ''}</Table.Cell>
						<Table.Cell class="text-muted-foreground">{l.tyre ?? ''}</Table.Cell>
						{#if weather}
							<Table.Cell class="text-right text-muted-foreground num">
								{l.grip !== null ? `${(l.grip * 100).toFixed(1)}%` : ''}
							</Table.Cell>
						{/if}
					</Table.Row>
				{/each}
			</Table.Body>
		</TableCard>
	</section>
{/if}

{#if data.penalties.length > 0}
	<section class="mb-10">
		<h2 class="mb-3 text-lg font-semibold tracking-tight">Penalties</h2>
		<TableCard>
			<Table.Header>
				<Table.Row>
					<Table.Head>Driver</Table.Head><Table.Head>Lap</Table.Head><Table.Head>
						Penalty
					</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.penalties as p (p.idx)}
					<Table.Row>
						<Table.Cell class="font-medium">{p.driver_name}</Table.Cell>
						<Table.Cell class="num">{p.given_on_lap ?? '–'}</Table.Cell>
						<Table.Cell>
							{#if p.time_penalty_ms}{p.time_penalty_ms / 1000}s time penalty
							{:else if p.drive_through_num_laps}Drive-through within {p.drive_through_num_laps} laps
							{:else if p.bop_amount}{p.bop_amount} kg ballast
							{:else}Penalty{/if}
						</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</TableCard>
	</section>
{/if}

{#if data.events.length > 0}
	<section class="mb-10">
		<Collapsible.Root>
			<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-lg font-semibold tracking-tight">
					Incidents
					<span class="ml-2 text-sm font-normal text-muted-foreground">
						{collisions.length} car contacts · {data.events.length - collisions.length} with the environment
					</span>
				</h2>
				<Collapsible.Trigger>
					{#snippet child({ props })}
						<Button
							variant="outline"
							size="sm"
							{...props}
							data-umami-event="session-incidents-toggle"
						>
							Show all {data.events.length}
						</Button>
					{/snippet}
				</Collapsible.Trigger>
			</div>
			<Collapsible.Content>
				<div
					class="mb-3 flex flex-wrap items-end gap-3"
					onchange={(e) => trackFilter('session-incidents', e)}
				>
					<label class="flex flex-col gap-1 text-xs text-muted-foreground">
						Type
						<NativeSelect.Root bind:value={typeFilter} size="sm" aria-label="Incident type">
							<NativeSelect.Option value="">All</NativeSelect.Option>
							<NativeSelect.Option value="car">Car contact</NativeSelect.Option>
							<NativeSelect.Option value="env">Environment</NativeSelect.Option>
						</NativeSelect.Root>
					</label>
					<label class="flex flex-col gap-1 text-xs text-muted-foreground">
						Driver
						<NativeSelect.Root bind:value={driverFilter} size="sm" aria-label="Driver">
							<NativeSelect.Option value="">All drivers</NativeSelect.Option>
							{#each eventDrivers as name (name)}
								<NativeSelect.Option value={name}>{name}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					</label>
					<label class="flex flex-col gap-1 text-xs text-muted-foreground">
						With
						<NativeSelect.Root bind:value={withFilter} size="sm" aria-label="Other driver">
							<NativeSelect.Option value="">Anyone</NativeSelect.Option>
							{#each eventOthers as name (name)}
								<NativeSelect.Option value={name}>{name}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					</label>
					<fieldset class="flex flex-col gap-1 text-xs text-muted-foreground">
						<legend class="mb-1">Impact (km/h)</legend>
						<div class="flex items-center gap-1.5">
							<Input
								type="number"
								min="0"
								inputmode="numeric"
								placeholder="min"
								aria-label="Minimum impact in km/h"
								class="h-7 w-20"
								bind:value={impactMin}
							/>
							<span aria-hidden="true">–</span>
							<Input
								type="number"
								min="0"
								inputmode="numeric"
								placeholder="max"
								aria-label="Maximum impact in km/h"
								class="h-7 w-20"
								bind:value={impactMax}
							/>
						</div>
					</fieldset>
					{#if filtersActive}
						<Button
							variant="ghost"
							size="sm"
							class="h-7"
							onclick={resetIncidentFilters}
							data-umami-event="filters-reset"
							data-umami-event-place="session-incidents"
						>
							Reset
						</Button>
					{/if}
					<span class="ml-auto text-xs text-muted-foreground" aria-live="polite">
						{shownEvents.length} of {data.events.length}
					</span>
				</div>
				<TableCard>
					<Table.Header>
						<Table.Row>
							<Table.Head>Type</Table.Head>
							<Table.Head>Driver</Table.Head>
							<Table.Head>With</Table.Head>
							<Table.Head
								class="text-right"
								aria-sort={impactSort === 'none'
									? 'none'
									: impactSort === 'asc'
										? 'ascending'
										: 'descending'}
							>
								<button
									type="button"
									class="-mr-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
									onclick={cycleImpactSort}
									data-umami-event="table-sort"
									data-umami-event-place="session-incidents"
									data-umami-event-column="impact"
									title="Sort by impact"
								>
									Impact
									{#if impactSort === 'desc'}<ArrowDownIcon class="size-3.5" />
									{:else if impactSort === 'asc'}<ArrowUpIcon class="size-3.5" />
									{:else}<ArrowUpDownIcon class="size-3.5 opacity-50" />{/if}
								</button>
							</Table.Head>
							<Table.Head>Replay</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each shownEvents as e (e.idx)}
							<Table.Row class={e.after_session_end ? 'text-muted-foreground' : ''}>
								<Table.Cell>
									{#if e.type === 'COLLISION_WITH_CAR'}<Badge variant="secondary">
											Car contact
										</Badge>
									{:else}<Badge variant="outline">Environment</Badge>{/if}
								</Table.Cell>
								<Table.Cell>{e.driver_name ?? '–'}</Table.Cell>
								<Table.Cell class="text-muted-foreground">{e.other_driver_name ?? ''}</Table.Cell>
								<Table.Cell class="text-right num">
									{e.impact_speed !== null ? `${e.impact_speed.toFixed(0)} km/h` : '–'}
								</Table.Cell>
								<Table.Cell>
									{#if e.replay_url}
										<Button
											variant={openReplays.has(e.idx) ? 'secondary' : 'ghost'}
											size="sm"
											class="h-7 gap-1.5 px-2"
											aria-expanded={openReplays.has(e.idx)}
											aria-controls="replay-{e.idx}"
											onclick={() => toggleReplay(e.idx)}
											data-umami-event="incident-replay"
											data-umami-event-action={openReplays.has(e.idx) ? 'hide' : 'show'}
										>
											{#if openReplays.has(e.idx)}<XIcon class="size-3.5" /> Hide{:else}<PlayIcon
													class="size-3.5"
												/> Replay{/if}
										</Button>
									{/if}
								</Table.Cell>
							</Table.Row>
							{#if e.replay_url && openReplays.has(e.idx)}
								<Table.Row id="replay-{e.idx}" class="bg-muted/30 hover:bg-muted/30">
									<Table.Cell colspan={5} class="p-3">
										<div class="flex flex-col items-start gap-2">
											{#if failedReplays.has(e.idx)}
												<p class="text-sm text-muted-foreground">
													The replay could not be loaded here.
												</p>
											{:else}
												<img
													src={e.replay_url}
													alt="Replay of the {e.type === 'COLLISION_WITH_CAR'
														? 'car contact'
														: 'incident'} involving {e.driver_name ?? 'a driver'}"
													class="max-h-[420px] w-auto max-w-full rounded-md border bg-black"
													onerror={() => failedReplays.add(e.idx)}
												/>
											{/if}
											<a
												class="inline-flex items-center gap-1 text-xs link"
												href={e.replay_url}
												data-umami-event="incident-replay-open"
												target="_blank"
												rel="external noopener"
											>
												Open GIF in new tab <ExternalLinkIcon class="size-3" />
											</a>
										</div>
									</Table.Cell>
								</Table.Row>
							{/if}
						{:else}
							<EmptyRow
								colspan={5}
								text={filtersActive ? 'No incidents match these filters.' : 'No incidents.'}
							/>
						{/each}
					</Table.Body>
				</TableCard>
			</Collapsible.Content>
		</Collapsible.Root>
	</section>
{/if}
