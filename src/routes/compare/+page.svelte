<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { goto } from '$app/navigation';
	import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
	import DriverPicker from '#lib/components/DriverPicker.svelte';
	import type { PickableDriver } from '#lib/driver-search.ts';
	import { day, gap, lapTime, number } from '#lib/format.ts';
	import { compareHref, driverHref, sessionHref } from '#lib/links.ts';
	import { getCarNames } from '#lib/cars.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const getCars = getCarNames();
	const carNames = $derived(getCars());
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());

	const A = 'var(--primary)';
	const B = 'var(--accent-2)';
	const DIM = '#3a4754';

	const short = (name: string | null | undefined) => (name ?? '').split(' ')[0] || 'Driver';
	const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });

	function fmt(v: number | null, format?: string) {
		if (v === null) return '–';
		if (format === 'position') return `P${v.toFixed(1)}`;
		if (format === 'signed') return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;
		if (format === 'percent') return `${v}%`;
		return number(v);
	}

	type Row = { a: number | null; b: number | null; lowerIsBetter?: boolean };
	function winner(r: Row): 'a' | 'b' | null {
		if (r.a === null || r.b === null || r.a === r.b) return null;
		return (r.lowerIsBetter ? r.a < r.b : r.a > r.b) ? 'a' : 'b';
	}
	function width(r: Row, side: 'a' | 'b') {
		const v = side === 'a' ? r.a : r.b;
		if (v === null) return 0;
		if (r.lowerIsBetter) {
			const best = Math.min(r.a ?? Infinity, r.b ?? Infinity);
			return (best / v) * 100;
		}
		const max = Math.max(Math.abs(r.a ?? 0), Math.abs(r.b ?? 0)) || 1;
		return Math.max(0, (v / max) * 100);
	}

	// The pickers show names. With JavaScript the form opens the GUID link directly; without it
	// the names are sent and the server finds the drivers.
	const byName = $derived(new Map(data.pickers.map((p) => [p.name.toLowerCase(), p.guid])));
	// Follow the page's drivers (e.g. after "swap"), but stay editable.
	let nameA = $derived(data.a?.name ?? '');
	let nameB = $derived(data.b?.name ?? '');
	// The driver picked from the list, which tells apart drivers with the same name.
	let pickedA = $derived(data.a ? { guid: data.a.guid, name: data.a.name ?? '' } : null);
	let pickedB = $derived(data.b ? { guid: data.b.guid, name: data.b.name ?? '' } : null);
	const guidFor = (name: string, picked: { guid: string; name: string } | null) =>
		picked && picked.name === name ? picked.guid : (byName.get(name.trim().toLowerCase()) ?? name);
	const guidA = $derived(guidFor(nameA, pickedA));
	const guidB = $derived(guidFor(nameB, pickedB));

	const field =
		'h-12 w-full rounded-md border border-input bg-background px-3 text-lg outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring';
</script>

<svelte:head>
	<title>
		{data.a && data.b ? `${data.a.name} vs ${data.b.name}` : 'Compare drivers'} · Syndicate Motorsport
	</title>
</svelte:head>
<Seo
	title={data.a && data.b ? `${data.a.name} vs ${data.b.name}` : 'Compare drivers'}
	description="Head to head: two Syndicate Motorsport drivers side by side."
/>

<header class="mb-8">
	<p class="eyebrow text-primary">Head to head</p>
	<h1 class="mt-3 display text-4xl sm:text-5xl">Compare drivers</h1>
</header>

<form
	method="GET"
	onsubmit={(e) => {
		e.preventDefault();
		void goto(compareHref(guidA, guidB));
	}}
	class="mb-12 grid items-end gap-4 rounded-lg border bg-card p-5 md:grid-cols-[1fr_auto_1fr_auto]"
>
	<div>
		<label for="pick-a" class="mb-1.5 block text-sm font-semibold" style:color={A}>Driver</label>
		<DriverPicker
			id="pick-a"
			name="a"
			drivers={data.pickers}
			bind:value={nameA}
			onpick={(d: PickableDriver) => (pickedA = d)}
			required
			placeholder="Type a name"
			class={field}
		/>
	</div>
	<p class="hidden pb-3 display text-xl text-muted-foreground md:block" aria-hidden="true">VS</p>
	<div>
		<label for="pick-b" class="mb-1.5 block text-sm font-semibold" style:color={B}>Opponent</label>
		<DriverPicker
			id="pick-b"
			name="b"
			drivers={data.pickers}
			bind:value={nameB}
			onpick={(d: PickableDriver) => (pickedB = d)}
			required
			placeholder="Type a name"
			class={field}
		/>
	</div>
	<div class="flex gap-2">
		<button
			type="submit"
			data-umami-event="compare-submit"
			class="h-12 rounded-md bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90"
		>
			Compare
		</button>
		{#if data.a && data.b}
			<a
				href={compareHref(data.b.guid, data.a.guid)}
				class="grid size-12 place-items-center rounded-md border border-input hover:border-primary"
				aria-label="Swap drivers"
				data-umami-event="compare-swap"
				title="Swap drivers"
			>
				<ArrowLeftRightIcon class="size-4" />
			</a>
		{/if}
	</div>
</form>

{#if !data.result}
	<p class="text-muted-foreground">
		{#if data.a && data.b && data.a.guid === data.b.guid}
			Pick two different drivers.
		{:else}
			Pick two drivers who have raced with us to see who finished ahead, their careers side by side
			and their best laps in the same car on the same track.
		{/if}
	</p>
{:else if data.a && data.b}
	{@const r = data.result}
	{@const other = r.together - r.aheadA - r.aheadB}
	<section aria-label="Races together" class="mb-14">
		<div class="grid grid-cols-3 items-end gap-4 text-center">
			<div>
				<p class="display text-4xl num sm:text-5xl" style:color={A}>{r.aheadA}</p>
				<p class="text-sm text-muted-foreground">
					times <a
						class="font-semibold text-foreground hover:underline"
						href={driverHref(data.a.guid)}
					>
						{short(data.a.name)}
					</a> finished ahead
				</p>
			</div>
			<div>
				<p class="display text-5xl num sm:text-6xl">{r.together}</p>
				<p class="text-sm text-muted-foreground">
					races together{#if r.first && r.last}
						· {monthYear.format(new Date(r.first))} – {monthYear.format(new Date(r.last))}{/if}
				</p>
			</div>
			<div>
				<p class="display text-4xl num sm:text-5xl" style:color={B}>{r.aheadB}</p>
				<p class="text-sm text-muted-foreground">
					times <a
						class="font-semibold text-foreground hover:underline"
						href={driverHref(data.b.guid)}
					>
						{short(data.b.name)}
					</a> finished ahead
				</p>
			</div>
		</div>
		{#if r.together}
			<div
				class="mt-6 flex h-3 overflow-hidden rounded-full"
				role="img"
				aria-label="{r.aheadA} to {r.aheadB} in races both finished; {other} races where one of them wasn't classified"
			>
				<div style:width="{(r.aheadA / r.together) * 100}%" style:background={A}></div>
				<div style:width="{(other / r.together) * 100}%" style:background={DIM}></div>
				<div style:width="{(r.aheadB / r.together) * 100}%" style:background={B}></div>
			</div>
			<p class="mt-2 text-center text-xs text-muted-foreground">
				Grey: {other} races where one of them didn't finish or was disqualified
			</p>
		{/if}
	</section>

	<div class="grid gap-14 lg:grid-cols-2">
		<section aria-labelledby="career" class="min-w-0">
			<h2 id="career" class="mb-5 eyebrow">Career</h2>
			<ul class="space-y-4">
				{#each r.rows as row (row.label)}
					{@const w = winner(row)}
					<li>
						<div class="mb-1 flex items-baseline justify-between text-sm">
							<span class="font-bold num" style:color={w === 'a' ? A : undefined}>
								{fmt(row.a, row.format)}
							</span>
							<span class="text-muted-foreground">{row.label}</span>
							<span class="font-bold num" style:color={w === 'b' ? B : undefined}>
								{fmt(row.b, row.format)}
							</span>
						</div>
						<div class="grid grid-cols-2 gap-1" aria-hidden="true">
							<div class="flex h-2 justify-end rounded-l bg-secondary">
								<div
									class="rounded-l"
									style:width="{width(row, 'a')}%"
									style:background={w === 'a' ? A : DIM}
								></div>
							</div>
							<div class="flex h-2 rounded-r bg-secondary">
								<div
									class="rounded-r"
									style:width="{width(row, 'b')}%"
									style:background={w === 'b' ? B : DIM}
								></div>
							</div>
						</div>
					</li>
				{/each}
			</ul>
		</section>

		<section aria-labelledby="meetings" class="min-w-0">
			<h2 id="meetings" class="mb-5 eyebrow">Last meetings</h2>
			{#if r.lastMeetings.length}
				<ul class="divide-y rounded-lg border bg-card">
					{#each r.lastMeetings as m (m.sessionId)}
						<li class="flex items-center gap-4 px-4 py-3">
							<span class="w-24 shrink-0 text-sm text-muted-foreground num">{day(m.date)}</span>
							<a
								class="min-w-0 flex-1 truncate font-semibold hover:text-primary"
								href={sessionHref(m.server, m.file)}
							>
								{tracks.label(m.track, m.config)}
							</a>
							<span
								class="w-12 text-right font-bold num"
								style:color={m.a !== null && (m.b === null || m.a < m.b) ? A : undefined}
							>
								{m.a !== null ? `P${m.a}` : 'DNF'}
							</span>
							<span
								class="w-12 text-right font-bold num"
								style:color={m.b !== null && (m.a === null || m.b < m.a) ? B : undefined}
							>
								{m.b !== null ? `P${m.b}` : 'DNF'}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">These two haven't raced each other yet.</p>
			{/if}
		</section>
	</div>

	<section aria-labelledby="same-car" class="mt-14">
		<h2 id="same-car" class="mb-1 eyebrow">Same car, same track</h2>
		<p class="mb-5 text-sm text-muted-foreground">
			Best clean laps in {number(r.sameCarCount)} combinations both have driven{r.sameCarCount >
			r.sameCar.length
				? `, latest ${r.sameCar.length} shown`
				: ''}.
		</p>
		{#if r.sameCar.length}
			<div class="overflow-x-auto rounded-lg border bg-card">
				<table class="w-full text-sm">
					<thead>
						<tr class="text-left text-xs tracking-widest text-muted-foreground uppercase">
							<th class="px-4 py-3 font-bold">Track · car</th>
							<th class="px-4 py-3 text-right font-bold" style:color={A}>{short(data.a.name)}</th>
							<th class="px-4 py-3 text-right font-bold" style:color={B}>{short(data.b.name)}</th>
							<th class="px-4 py-3 text-right font-bold">Gap</th>
						</tr>
					</thead>
					<tbody>
						{#each r.sameCar as l (`${l.track}|${l.config}|${l.car}`)}
							<tr class="border-t">
								<td class="px-4 py-3">
									<span class="font-semibold">{tracks.label(l.track, l.config)}</span>
									<div class="text-xs text-muted-foreground">{carNames.get(l.car)}</div>
								</td>
								<td
									class="px-4 py-3 text-right num"
									style:color={l.a < l.b ? A : undefined}
									class:font-bold={l.a < l.b}
								>
									{lapTime(l.a)}
								</td>
								<td
									class="px-4 py-3 text-right num"
									style:color={l.b < l.a ? B : undefined}
									class:font-bold={l.b < l.a}
								>
									{lapTime(l.b)}
								</td>
								<td class="px-4 py-3 text-right text-muted-foreground num">
									{gap(Math.abs(l.a - l.b))}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
{/if}
