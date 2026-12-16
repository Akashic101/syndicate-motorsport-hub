<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { carOg } from '#lib/og.ts';
	import CarIcon from '@lucide/svelte/icons/car';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import EmptyRow from '#lib/components/EmptyRow.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SessionBadge from '#lib/components/SessionBadge.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import TableCard from '#lib/components/TableCard.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { dateTime, day, lapTime, number, prettyName } from '#lib/format.ts';
	import { carsHref, driverHref, sessionHref, trackHref } from '#lib/links.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());

	const car = $derived(data.car);
	const name = $derived(car?.name ?? prettyName(data.model));
	const skins = $derived(
		Array.isArray(car?.skin_images) ? (car.skin_images as { skin: string; url: string }[]) : []
	);
	// Picked skin replaces the big image.
	let selected = $state<string | null>(null);
	const hero = $derived(skins.find((s) => s.skin === selected)?.url ?? car?.image_url ?? null);

	const specs = $derived(
		[
			['Power', car?.bhp ? `${number(car.bhp)} bhp` : null],
			['Torque', car?.torque_nm ? `${number(car.torque_nm)} Nm` : null],
			['Weight', car?.weight_kg ? `${number(car.weight_kg)} kg` : null],
			['Power-to-weight', car?.pw_ratio ? `${car.pw_ratio.toFixed(2)} kg/hp` : null],
			['Top speed', car?.top_speed_kmh ? `${number(car.top_speed_kmh)} km/h` : null],
			['0–100 km/h', car?.acceleration_s ? `${car.acceleration_s.toFixed(1)} s` : null],
			['Drivetrain', car?.drivetrain ?? null],
			['Gearbox', car?.transmission ?? null],
			['Country', car?.country ?? null],
			['Year', car?.year ? String(car.year) : null],
			['Author', car?.author ?? null]
		].filter((s): s is [string, string] => s[1] !== null)
	);
	const otherTags = $derived(
		(car?.tags ?? []).filter(
			(t) =>
				!t.startsWith('#') &&
				![
					'rwd',
					'fwd',
					'awd',
					'4wd',
					'manual',
					'semiautomatic',
					'automatic',
					'sequential'
				].includes(t.toLowerCase())
		)
	);
</script>

<svelte:head><title>{name} · Cars · Syndicate Motorsport</title></svelte:head>
<Seo
	title={name}
	description="Specs, lap records and results for the {name} at Syndicate Motorsport."
	image={carOg(data.model, car?.laps)}
/>

<PageHeader
	back={{ href: carsHref(), label: 'Cars' }}
	title={name}
	description={[car?.brand, car?.year, car?.class].filter(Boolean).join(' · ') || data.model}
>
	{#snippet eyebrow()}
		{#if car}
			{#if car.is_mod}<Badge variant="outline">Mod</Badge>{:else}<Badge
					variant="outline"
					class="border-primary/40 text-primary"
				>
					Default content
				</Badge>{/if}
			{#each car.series ?? [] as s (s)}<Badge variant="secondary">
					<a href={carsHref({ series: s })}>{s.slice(1)}</a>
				</Badge>{/each}
		{:else}
			<Badge variant="outline">No longer installed</Badge>
		{/if}
	{/snippet}
	{#snippet actions()}
		{#if car?.download_url}
			<Button
				variant="outline"
				href={car.download_url}
				target="_blank"
				rel="external noopener"
				data-umami-event="mod-download"
				data-umami-event-kind="car"
				data-umami-event-item={car.model}
			>
				<DownloadIcon /> Download mod
			</Button>
		{/if}
	{/snippet}
</PageHeader>

<section class="mb-10 grid gap-6 lg:grid-cols-[3fr_2fr]">
	<div>
		<div class="aspect-video overflow-hidden rounded-xl border bg-muted">
			{#if hero}
				<img
					src={hero}
					alt="{name}{selected ? `, skin ${selected}` : ''}"
					class="size-full object-cover"
				/>
			{:else}
				<div class="flex size-full items-center justify-center text-muted-foreground/40">
					<CarIcon class="size-16" />
				</div>
			{/if}
		</div>
		{#if skins.length > 1}
			<div class="mt-3">
				<h2 class="mb-2 text-sm font-medium text-muted-foreground">
					Skins
					<span class="font-normal">
						{(car?.skins?.length ?? 0) > skins.length
							? `· showing ${skins.length} of ${car?.skins?.length}`
							: `· ${skins.length}`}
					</span>
				</h2>
				<div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
					{#each skins as s (s.skin)}
						<button
							type="button"
							class="aspect-video overflow-hidden rounded-md border transition hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none {(selected ??
								skins[0]?.skin) === s.skin
								? 'ring-2 ring-primary'
								: ''}"
							title={s.skin}
							aria-label="Show skin {s.skin}"
							aria-pressed={(selected ?? skins[0]?.skin) === s.skin}
							onclick={() => (selected = s.skin)}
							data-umami-event="car-skin"
						>
							<img src={s.url} alt="" loading="lazy" class="size-full object-cover" />
						</button>
					{/each}
				</div>
			</div>
		{/if}
	</div>

	<div class="space-y-4">
		<Card.Root size="sm">
			<Card.Content>
				<dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
					{#each specs as [label, value] (label)}
						<dt class="text-muted-foreground">{label}</dt>
						<dd class="text-right font-medium num">{value}</dd>
					{:else}
						<dt class="col-span-2 text-muted-foreground">No specs published for this car.</dt>
					{/each}
				</dl>
			</Card.Content>
		</Card.Root>
		{#if car?.description}
			<p class="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
				{car.description}
			</p>
		{/if}
		{#if otherTags.length}
			<div class="flex flex-wrap gap-1">
				{#each otherTags as t (t)}<Badge variant="outline" class="font-normal">{t}</Badge>{/each}
			</div>
		{/if}
		<p class="text-xs text-muted-foreground">
			{#if data.servers.length}Installed on {data.servers.map((s) => s.name).join(', ')}.{/if}
			Folder: <code class="font-mono">{data.model}</code>
		</p>
	</div>
</section>

<section class="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<StatCard label="Sessions" value={number(car?.sessions ?? data.recent.length)} />
	<StatCard label="Laps" value={number(car?.laps ?? 0)} />
	<StatCard label="Drivers" value={number(car?.drivers ?? 0)} />
	<StatCard label="Last driven" value={car?.last_date ? day(car.last_date) : 'Never'} />
</section>

<section class="mb-10">
	<div class="mb-3">
		<h2 class="text-lg font-semibold tracking-tight">Lap records by track</h2>
		<p class="text-xs text-muted-foreground">Fastest clean lap in this car on each layout.</p>
	</div>
	<TableCard>
		<Table.Header>
			<Table.Row>
				<Table.Head>Track</Table.Head>
				<Table.Head>Record holder</Table.Head>
				<Table.Head class="text-right">Lap</Table.Head>
				<Table.Head class="text-right">Drivers</Table.Head>
				<Table.Head class="text-right">Date</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each data.trackRecords as r (`${r.track_name}|${r.track_config}`)}
				<Table.Row>
					<Table.Cell>
						<a
							class="font-medium link"
							href={trackHref(r.track_name, { config: r.track_config, car: data.model })}
						>
							{tracks.label(r.track_name, r.track_config)}
						</a>
						<div class="font-mono text-[11px] text-muted-foreground/70">
							{r.track_name}{r.track_config ? ` / ${r.track_config}` : ''}
						</div>
					</Table.Cell>
					<Table.Cell>
						<a class="link" href={driverHref(r.driver_guid)}>{r.driver_name}</a>
					</Table.Cell>
					<Table.Cell class="text-right font-semibold text-fastest num">
						{lapTime(r.lap_time_ms)}
					</Table.Cell>
					<Table.Cell class="text-right num">{r.drivers}</Table.Cell>
					<Table.Cell class="text-right text-muted-foreground num">{day(r.date)}</Table.Cell>
				</Table.Row>
			{:else}
				<EmptyRow colspan={5} text="Nobody has set a clean lap in this car yet." />
			{/each}
		</Table.Body>
	</TableCard>
</section>

{#if data.recent.length}
	<section>
		<h2 class="mb-3 text-lg font-semibold tracking-tight">Recent sessions</h2>
		<TableCard>
			<Table.Header>
				<Table.Row>
					<Table.Head>Date</Table.Head>
					<Table.Head>Type</Table.Head>
					<Table.Head>Track</Table.Head>
					<Table.Head>Event</Table.Head>
					<Table.Head>Server</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.recent as s (s.id)}
					<Table.Row>
						<Table.Cell class="text-muted-foreground num">
							<a class="link" href={sessionHref(s.server.slug, s.file_name)}>{dateTime(s.date)}</a>
						</Table.Cell>
						<Table.Cell><SessionBadge type={s.type} variant={s.variant} /></Table.Cell>
						<Table.Cell>{tracks.label(s.track_name, s.track_config)}</Table.Cell>
						<Table.Cell class="max-w-72 truncate text-muted-foreground">
							{s.event_name || '–'}
						</Table.Cell>
						<Table.Cell class="text-xs text-muted-foreground">{s.server.name}</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</TableCard>
	</section>
{/if}
