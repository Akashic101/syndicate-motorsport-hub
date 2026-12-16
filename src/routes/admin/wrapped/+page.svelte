<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { dateTime, number } from '#lib/format.ts';
	import { driverHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Filter = 'all' | 'seen' | 'unseen' | 'unseen-linked';
	let filter = $state<Filter>('all');

	const seen = $derived(data.rows.filter((r) => r.views > 0));
	const finished = $derived(seen.filter((r) => r.finished));
	const unseenLinked = $derived(data.rows.filter((r) => r.views === 0 && r.canOpen));
	const shown = $derived(
		data.rows.filter((r) =>
			filter === 'seen'
				? r.views > 0
				: filter === 'unseen'
					? r.views === 0
					: filter === 'unseen-linked'
						? r.views === 0 && r.canOpen
						: true
		)
	);
	const pct = (n: number) => (data.rows.length ? Math.round((n / data.rows.length) * 100) : 0);
	const filters: { value: Filter; label: string }[] = [
		{ value: 'all', label: 'All' },
		{ value: 'seen', label: 'Seen' },
		{ value: 'unseen', label: 'Not seen' },
		{ value: 'unseen-linked', label: 'Not seen, but can open it' }
	];
</script>

<svelte:head>
	<title>Wrapped views · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Wrapped {data.year} views"
	description="Who has opened their own Wrapped on /wrapped, and how far they clicked through."
/>

<dl class="mb-8 grid gap-4 sm:grid-cols-4">
	{#each [{ label: 'Have a Wrapped', value: data.rows.length, sub: null }, { label: 'Seen it', value: seen.length, sub: `${pct(seen.length)}%` }, { label: 'Clicked to the end', value: finished.length, sub: `${pct(finished.length)}%` }, { label: 'Not seen, can open it', value: unseenLinked.length, sub: 'signed in, Steam linked' }] as s (s.label)}
		<div class="rounded-lg border bg-card p-4">
			<dt class="text-sm text-muted-foreground">{s.label}</dt>
			<dd class="mt-1 text-2xl font-bold num">
				{number(s.value)}
				{#if s.sub}<span class="text-sm font-normal text-muted-foreground">{s.sub}</span>{/if}
			</dd>
		</div>
	{/each}
</dl>

<div class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter">
	{#each filters as f (f.value)}
		<button
			type="button"
			class={[
				'rounded-md border px-3 py-1.5 text-sm',
				filter === f.value
					? 'border-primary bg-primary text-primary-foreground'
					: 'hover:border-primary'
			]}
			aria-pressed={filter === f.value}
			onclick={() => (filter = f.value)}
			data-umami-event="admin-wrapped-filter"
			data-umami-event-filter={f.value}
		>
			{f.label}
		</button>
	{/each}
</div>

<div class="rounded-lg border bg-card">
	<Table.Root>
		<Table.Header>
			<Table.Row>
				<Table.Head>Driver</Table.Head>
				<Table.Head>Discord</Table.Head>
				<Table.Head>Status</Table.Head>
				<Table.Head class="text-right">Cards</Table.Head>
				<Table.Head class="text-right">Visits</Table.Head>
				<Table.Head>First seen</Table.Head>
				<Table.Head>Last seen</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each shown as r (r.guid)}
				<Table.Row>
					<Table.Cell>
						<a href={driverHref(r.guid)} class="font-medium hover:underline">{r.name}</a>
					</Table.Cell>
					<Table.Cell class="text-muted-foreground">{r.discord ?? '–'}</Table.Cell>
					<Table.Cell>
						{#if r.finished}<Badge>Finished</Badge>
						{:else if r.views}<Badge variant="secondary">Opened</Badge>
						{:else if r.canOpen}<Badge variant="outline">Not seen</Badge>
						{:else}<span class="text-sm text-muted-foreground">Not signed in</span>{/if}
					</Table.Cell>
					<Table.Cell class="text-right num">
						{r.views ? `${r.cardsSeen} / ${r.cardsTotal ?? '?'}` : '–'}
					</Table.Cell>
					<Table.Cell class="text-right num">{r.views || '–'}</Table.Cell>
					<Table.Cell class="text-sm">{r.firstSeen ? dateTime(r.firstSeen) : '–'}</Table.Cell>
					<Table.Cell class="text-sm">{r.lastSeen ? dateTime(r.lastSeen) : '–'}</Table.Cell>
				</Table.Row>
			{/each}
		</Table.Body>
	</Table.Root>
</div>
