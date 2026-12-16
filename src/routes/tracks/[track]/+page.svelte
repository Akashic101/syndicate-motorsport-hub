<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { trackOg } from '#lib/og.ts';
	import { trackFilter } from '#lib/analytics.ts';
	import {
		carHref,
		driverHref,
		sessionHref,
		resultsHref,
		trackHref,
		tracksHref
	} from '#lib/links.ts';
	import { goto } from '$app/navigation';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import EmptyRow from '#lib/components/EmptyRow.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SessionBadge from '#lib/components/SessionBadge.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import TableCard from '#lib/components/TableCard.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as NativeSelect from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { dateTime, day, lapTime, number, sector } from '#lib/format.ts';
	import { getTrackNames, yearLabel } from '#lib/tracks.ts';
	import { getCarNames } from '#lib/cars.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const getCars = getCarNames();
	const carNames = $derived(getCars());
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());
	const info = $derived(tracks.get(data.track, data.config));

	function navigate(form: HTMLFormElement) {
		const params: Record<string, string> = { config: data.config };
		for (const [k, v] of new FormData(form)) if (typeof v === 'string' && v) params[k] = v;
		void goto(trackHref(data.track, params), { reset: false });
	}

	const best = $derived(data.leaderboard[0]?.lap_time_ms ?? null);

	const circuit = $derived(data.circuit);
	const circuitFacts = $derived(
		[
			['Opened', circuit?.opened ? String(circuit.opened) : null],
			['Location', [circuit?.location, circuit?.country].filter(Boolean).join(', ') || null]
		].filter((f): f is [string, string] => f[1] !== null)
	);
	const mapUrl = $derived(
		circuit?.latitude != null && circuit.longitude != null
			? `https://www.openstreetmap.org/?mlat=${circuit.latitude}&mlon=${circuit.longitude}#map=15/${circuit.latitude}/${circuit.longitude}`
			: null
	);
	const hostname = (url: string) => new URL(url).hostname.replace(/^www\./, '');

	const c = $derived(data.content);
	const facts = $derived(
		[
			['Length', c?.length_m ? `${(c.length_m / 1000).toFixed(2)} km` : null],
			['Width', c?.width ?? null],
			['Pit boxes', c?.pitboxes ? String(c.pitboxes) : null],
			['Direction', c?.run ? c.run.charAt(0).toUpperCase() + c.run.slice(1) : null],
			['Location', [c?.city, c?.country].filter(Boolean).join(', ') || null],
			['Year', c?.year ? String(c.year) : null],
			['Author', c?.author ?? null]
		].filter((f): f is [string, string] => f[1] !== null)
	);
</script>

<svelte:head>
	<title>{tracks.label(data.track, data.config)} · Tracks · Syndicate Motorsport</title>
</svelte:head>
<Seo
	title={tracks.label(data.track, data.config)}
	description="Lap records, results and facts for {tracks.label(
		data.track,
		data.config
	)} at Syndicate Motorsport."
	image={trackOg(data.track, data.config, data.stats?.races)}
/>

<PageHeader
	back={{ href: tracksHref(), label: 'Tracks' }}
	description="Layout: {info.layout ?? 'Default'}"
>
	{#snippet title()}
		{info.name}
		{#if info.year}<span class="ml-1 font-normal text-muted-foreground">
				{yearLabel(info.year, info.decade)}
			</span>{/if}
	{/snippet}
	{#if data.layouts.length > 1}
		<div class="mt-4 flex flex-wrap gap-1.5">
			{#each data.layouts as l (l.track_config)}
				<Button
					data-umami-event="track-layout"
					data-umami-event-layout={l.track_config || 'default'}
					size="sm"
					variant={l.track_config === data.config ? 'secondary' : 'ghost'}
					href={trackHref(data.track, { config: l.track_config })}
					class={l.track_config === data.config
						? 'ring-1 ring-primary/50'
						: 'text-muted-foreground'}
				>
					{l.layout ?? 'Default'} <span class="num opacity-60">{l.sessions}</span>
				</Button>
			{/each}
		</div>
	{/if}
</PageHeader>

{#if c}
	<section class="mb-10 grid gap-6 lg:grid-cols-[3fr_2fr]">
		<div class="grid gap-3 sm:grid-cols-[3fr_2fr]">
			<!-- Preview and layout share one fixed height, so a tall layout can't stretch the row. -->
			<div class="aspect-video overflow-hidden rounded-xl border bg-muted sm:aspect-auto sm:h-56">
				{#if c.preview_url}<img
						src={c.preview_url}
						alt="Preview of {c.name}"
						class="size-full object-cover"
					/>{/if}
			</div>
			{#if c.map_url}
				<div
					class="flex h-56 items-center justify-center overflow-hidden rounded-xl border bg-muted/40 p-3"
				>
					<img src={c.map_url} alt="Map of {c.name}" class="size-full object-contain" />
				</div>
			{/if}
		</div>
		<div class="space-y-4">
			<div class="flex flex-wrap items-center gap-2">
				{#if c.is_mod}<Badge variant="outline">Mod</Badge>{:else}<Badge
						variant="outline"
						class="border-primary/40 text-primary"
					>
						Default content
					</Badge>{/if}
				{#if data.stats.sessions === 0}<Badge variant="secondary">Never driven</Badge>{/if}
				{#if c.download_url}
					<Button
						data-umami-event="mod-download"
						data-umami-event-kind="track"
						data-umami-event-item={data.track}
						variant="outline"
						size="sm"
						href={c.download_url}
						target="_blank"
						rel="external noopener"
						class="ml-auto"
					>
						<DownloadIcon /> Download mod
					</Button>
				{/if}
			</div>
			{#if facts.length}
				<Card.Root size="sm">
					<Card.Content>
						<dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
							{#each facts as [label, value] (label)}
								<dt class="text-muted-foreground">{label}</dt>
								<dd class="text-right font-medium num">{value}</dd>
							{/each}
						</dl>
					</Card.Content>
				</Card.Root>
			{/if}
			{#if c.description}
				<p class="line-clamp-6 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
					{c.description}
				</p>
			{/if}
		</div>
	</section>
{/if}

<section class="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<StatCard label="Sessions" value={number(data.stats.sessions)} />
	<StatCard label="Races" value={number(data.stats.races)} />
	<StatCard label="Laps" value={number(data.stats.laps)} />
	<StatCard
		label="Lap record"
		value={best !== null ? lapTime(best) : '–'}
		hint={data.stats.first_date
			? `${day(data.stats.first_date)} – ${day(data.stats.last_date)}`
			: 'Not driven yet'}
	/>
</section>

<section class="mb-10">
	<div class="mb-3 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 class="text-lg font-semibold tracking-tight">Leaderboard</h2>
			<p class="text-xs text-muted-foreground">Best clean lap (no cuts) per driver.</p>
		</div>
		<form
			class="flex flex-wrap gap-2"
			onchange={(e) => {
				trackFilter('track-records', e);
				navigate(e.currentTarget);
			}}
		>
			<NativeSelect.Root name="car" class="max-w-72" value={data.car ?? 'all'} aria-label="Car">
				<NativeSelect.Option value="all">All cars</NativeSelect.Option>
				{#each data.cars as c (c.car_model)}
					<NativeSelect.Option value={c.car_model}>
						{carNames.get(c.car_model)} ({c.drivers} drivers)
					</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
			<NativeSelect.Root name="server" value={data.serverSlug} aria-label="Server">
				<NativeSelect.Option value="">All servers</NativeSelect.Option>
				{#each data.servers as s (s.slug)}
					<NativeSelect.Option value={s.slug}>{s.name}</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
		</form>
	</div>
	<TableCard>
		<Table.Header>
			<Table.Row>
				<Table.Head class="w-12">#</Table.Head>
				<Table.Head>Driver</Table.Head>
				{#if !data.car}<Table.Head>Car</Table.Head>{/if}
				<Table.Head class="text-right">Lap</Table.Head>
				<Table.Head class="text-right">Gap</Table.Head>
				<Table.Head class="text-right">Sectors</Table.Head>
				<Table.Head class="text-right">Date</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each data.leaderboard as l, i (l.driver_guid)}
				<Table.Row>
					<Table.Cell class="font-semibold num">{i + 1}</Table.Cell>
					<Table.Cell>
						<a class="font-medium link" href={driverHref(l.driver_guid)}>{l.driver_name}</a>
					</Table.Cell>
					{#if !data.car}<Table.Cell class="text-muted-foreground">
							{#if carNames.has(l.car_model)}<a class="link" href={carHref(l.car_model ?? '')}>
									{carNames.get(l.car_model)}
								</a>{:else}{carNames.get(l.car_model)}{/if}
						</Table.Cell>{/if}
					<Table.Cell class="text-right num {i === 0 ? 'font-semibold text-fastest' : ''}">
						{lapTime(l.lap_time_ms)}
					</Table.Cell>
					<Table.Cell class="text-right text-muted-foreground num">
						{i === 0 || best === null ? '' : `+${lapTime(l.lap_time_ms - best)}`}
					</Table.Cell>
					<Table.Cell class="text-right text-xs text-muted-foreground num">
						{(l.sectors_ms ?? []).map(sector).join(' · ')}
					</Table.Cell>
					<Table.Cell class="text-right text-muted-foreground num">
						{#if l.serverSlug && l.fileName}<a
								class="link"
								href={sessionHref(l.serverSlug, l.fileName)}
							>
								{day(l.date)}
							</a>{:else}{day(l.date)}{/if}
					</Table.Cell>
				</Table.Row>
			{:else}
				<EmptyRow colspan={7} text="No clean laps for this selection." />
			{/each}
		</Table.Body>
	</TableCard>
</section>

<section>
	<div class="mb-3 flex items-end justify-between gap-3">
		<h2 class="text-lg font-semibold tracking-tight">Recent sessions</h2>
		<Button
			data-umami-event="track-all-sessions"
			variant="ghost"
			size="sm"
			href={resultsHref({ track: data.track })}
		>
			All sessions<ArrowRightIcon />
		</Button>
	</div>
	<TableCard>
		<Table.Header>
			<Table.Row>
				<Table.Head>Date</Table.Head><Table.Head>Type</Table.Head><Table.Head>
					Event
				</Table.Head><Table.Head>Winner / fastest</Table.Head><Table.Head>Server</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each data.recent as s (s.id)}
				<Table.Row>
					<Table.Cell class="text-muted-foreground num">
						<a class="link" href={sessionHref(s.server.slug, s.file_name)}>{dateTime(s.date)}</a>
					</Table.Cell>
					<Table.Cell><SessionBadge type={s.type} variant={s.variant} /></Table.Cell>
					<Table.Cell class="max-w-72 truncate text-muted-foreground">
						{s.event_name || '–'}
					</Table.Cell>
					<Table.Cell>{s.leader_name ?? '–'}</Table.Cell>
					<Table.Cell class="text-xs text-muted-foreground">{s.server.name}</Table.Cell>
				</Table.Row>
			{/each}
		</Table.Body>
	</TableCard>
</section>

{#if circuit}
	<section aria-labelledby="real-circuit" class="mt-14">
		<h2 id="real-circuit" class="text-lg font-semibold tracking-tight">
			The real circuit{#if circuit.label}: {circuit.label}{/if}
		</h2>
		<div class={['grid gap-6', circuit.image_url && 'lg:grid-cols-[3fr_2fr]']}>
			<div class="space-y-4">
				{#if circuit.summary}
					<p class="max-w-prose leading-relaxed">{circuit.summary}</p>
				{/if}
				{#if circuitFacts.length || circuit.website || mapUrl}
					<dl class="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
						{#each circuitFacts as [label, value] (label)}
							<dt class="text-muted-foreground">{label}</dt>
							<dd class="font-medium">{value}</dd>
						{/each}
						{#if circuit.website}
							<dt class="text-muted-foreground">Website</dt>
							<dd>
								<a
									data-umami-event="circuit-link"
									data-umami-event-target="website"
									href={circuit.website}
									rel="external noopener nofollow"
									target="_blank"
									class="link"
								>
									{hostname(circuit.website)}
								</a>
							</dd>
						{/if}
						{#if mapUrl}
							<dt class="text-muted-foreground">Map</dt>
							<dd>
								<a
									data-umami-event="circuit-link"
									data-umami-event-target="map"
									href={mapUrl}
									rel="external noopener"
									target="_blank"
									class="link"
								>
									OpenStreetMap
								</a>
							</dd>
						{/if}
					</dl>
				{/if}
				<div class="flex flex-wrap gap-2">
					{#if circuit.wikipedia_url}
						<Button
							data-umami-event="circuit-link"
							data-umami-event-target="wikipedia"
							variant="outline"
							size="sm"
							href={circuit.wikipedia_url}
							target="_blank"
							rel="external noopener"
						>
							Read more on Wikipedia <ExternalLinkIcon />
						</Button>
					{/if}
					{#if circuit.racingcircuits_url}
						<Button
							data-umami-event="circuit-link"
							data-umami-event-target="racingcircuits"
							variant="outline"
							size="sm"
							href={circuit.racingcircuits_url}
							target="_blank"
							rel="external noopener"
						>
							History on racingcircuits.info <ExternalLinkIcon />
						</Button>
					{/if}
				</div>
				{#if circuit.summary}
					<p class="text-xs text-muted-foreground">
						Text from
						<a
							data-umami-event="circuit-link"
							data-umami-event-target="wikipedia-credit"
							href={circuit.wikipedia_url}
							rel="external noopener"
							class="underline hover:text-foreground"
						>
							Wikipedia
						</a>, licensed
						<a
							data-umami-event="circuit-link"
							data-umami-event-target="licence"
							href="https://creativecommons.org/licenses/by-sa/4.0/"
							rel="external noopener license"
							class="underline hover:text-foreground"
						>
							CC BY-SA 4.0
						</a>.
					</p>
				{/if}
			</div>
			{#if circuit.image_url}
				<figure>
					<img
						src={circuit.image_url}
						alt={circuit.label ?? ''}
						loading="lazy"
						class="aspect-video w-full rounded-xl border bg-muted object-cover"
					/>
					<figcaption class="mt-1.5 text-xs text-muted-foreground">
						Photo{#if circuit.image_credit}: {circuit.image_credit}{/if} ·
						<a
							data-umami-event="circuit-link"
							data-umami-event-target="photo"
							href={circuit.image_page_url}
							rel="external noopener"
							class="underline hover:text-foreground"
						>
							{circuit.image_license}, Wikimedia Commons
						</a>
					</figcaption>
				</figure>
			{/if}
		</div>
	</section>
{/if}
