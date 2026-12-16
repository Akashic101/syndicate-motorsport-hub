<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { trackFilter } from '#lib/analytics.ts';
	import { driverHref, sessionHref, resultsHref } from '#lib/links.ts';
	import { goto } from '$app/navigation';
	import SearchIcon from '@lucide/svelte/icons/search';
	import EmptyRow from '#lib/components/EmptyRow.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	import TableCard from '#lib/components/TableCard.svelte';
	import { Input } from '#lib/components/ui/input/index.ts';
	import * as NativeSelect from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import SessionBadge from '#lib/components/SessionBadge.svelte';
	import { dateTime, number } from '#lib/format.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());
	const trackOptions = $derived(
		data.tracks
			.map((t) => ({ ...t, label: tracks.circuit(t.value) }))
			.sort((a, b) => a.label.localeCompare(b.label))
	);

	const types = [
		{ value: '', label: 'All types' },
		{ value: 'RACE', label: 'Races' },
		{ value: 'QUALIFY', label: 'Qualifying' },
		{ value: 'PRACTICE', label: 'Practice' },
		{ value: 'time-attack', label: 'Time attack' }
	];

	function applyFilters(form: HTMLFormElement) {
		const params: Record<string, string> = {};
		for (const [key, value] of new FormData(form)) {
			if (typeof value === 'string' && value.trim()) params[key] = value.trim();
		}
		void goto(resultsHref(params), { reset: false });
	}
</script>

<svelte:head><title>Results · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Results"
	description="Every race, qualifying and practice session on the Syndicate Motorsport servers."
/>

<PageHeader title="Results" description="{number(data.total)} sessions" />

<form
	class="mb-4 flex flex-wrap gap-2"
	onchange={(e) => {
		trackFilter('results', e);
		applyFilters(e.currentTarget);
	}}
	onsubmit={(e) => {
		e.preventDefault();
		applyFilters(e.currentTarget);
	}}
>
	<NativeSelect.Root name="server" value={data.filters.server} aria-label="Server">
		<NativeSelect.Option value="">All servers</NativeSelect.Option>
		{#each data.servers as s (s.slug)}
			<NativeSelect.Option value={s.slug}>{s.name}</NativeSelect.Option>
		{/each}
	</NativeSelect.Root>
	<NativeSelect.Root name="type" value={data.filters.type} aria-label="Session type">
		{#each types as t (t.value)}
			<NativeSelect.Option value={t.value}>{t.label}</NativeSelect.Option>
		{/each}
	</NativeSelect.Root>
	<NativeSelect.Root name="track" value={data.filters.track} aria-label="Track" class="max-w-64">
		<NativeSelect.Option value="">All tracks</NativeSelect.Option>
		{#each trackOptions as t (t.value)}
			<NativeSelect.Option value={t.value}>{t.label} ({t.sessions})</NativeSelect.Option>
		{/each}
	</NativeSelect.Root>
	<div class="relative min-w-56 flex-1">
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
		/>
		<Input
			name="q"
			type="search"
			class="pl-8"
			placeholder="Search event name…"
			value={data.filters.q}
			aria-label="Event name"
		/>
	</div>
</form>

<TableCard>
	<Table.Header>
		<Table.Row>
			<Table.Head>Date</Table.Head>
			<Table.Head>Type</Table.Head>
			<Table.Head>Track</Table.Head>
			<Table.Head>Event</Table.Head>
			<Table.Head>Winner / fastest</Table.Head>
			<Table.Head class="text-right">Drivers</Table.Head>
			<Table.Head class="text-right">Laps</Table.Head>
			<Table.Head>Server</Table.Head>
		</Table.Row>
	</Table.Header>
	<Table.Body>
		{#each data.sessions as s (s.id)}
			<Table.Row>
				<Table.Cell class="text-muted-foreground num">
					<a class="link" href={sessionHref(s.server.slug, s.file_name)}>{dateTime(s.date)}</a>
				</Table.Cell>
				<Table.Cell><SessionBadge type={s.type} variant={s.variant} /></Table.Cell>
				<Table.Cell class="font-medium">{tracks.label(s.track_name, s.track_config)}</Table.Cell>
				<Table.Cell class="max-w-72 truncate text-muted-foreground" title={s.event_name}>
					{s.event_name || '–'}
				</Table.Cell>
				<Table.Cell>
					{#if s.leader_guid}
						<a class="link" href={driverHref(s.leader_guid)}>{s.leader_name}</a>
					{:else}<span class="text-muted-foreground">–</span>{/if}
				</Table.Cell>
				<Table.Cell class="text-right num">{s.driver_count}</Table.Cell>
				<Table.Cell class="text-right num">{number(s.lap_count)}</Table.Cell>
				<Table.Cell class="text-xs text-muted-foreground">{s.server.name}</Table.Cell>
			</Table.Row>
		{:else}
			<EmptyRow colspan={8} text="No sessions match these filters." />
		{/each}
	</Table.Body>
</TableCard>

<Pagination
	page={data.page}
	pageSize={data.pageSize}
	total={data.total}
	href={(p: number) => resultsHref({ ...data.filters, page: p > 1 ? p : null })}
/>
