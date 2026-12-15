<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import RadioIcon from '@lucide/svelte/icons/radio';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import LogInIcon from '@lucide/svelte/icons/log-in';
	import ThermometerIcon from '@lucide/svelte/icons/thermometer';
	import CloudSunIcon from '@lucide/svelte/icons/cloud-sun';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import Flag from '#lib/components/Flag.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { isNewBest, liveOrder, progress, timeLeft, type LiveServer } from '#lib/live.ts';
	import { lapTime } from '#lib/format.ts';
	import { driverHref } from '#lib/links.ts';
	import { getTrackNames } from '#lib/tracks.ts';

	/**
	 * "Live on the servers": what each server runs now. Asked every minute while visible; a card
	 * opened to its live timing makes it every 15 seconds.
	 */
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());

	let servers = $state<LiveServer[] | null>(null);
	let now = $state(Date.now());
	const open = new SvelteSet<string>();

	async function refresh() {
		if (document.visibilityState !== 'visible') return;
		const list = await fetch(resolve('/live'))
			.then((r) => (r.ok ? (r.json() as Promise<LiveServer[]>) : null))
			.catch(() => null);
		if (list) servers = liveOrder(list);
		now = Date.now();
	}

	onMount(() => {
		void refresh();
		const onVisible = () => void refresh();
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	$effect(() => {
		const timer = setInterval(() => void refresh(), open.size ? 15_000 : 60_000);
		return () => clearInterval(timer);
	});

	function toggle(slug: string) {
		if (open.has(slug)) open.delete(slug);
		else {
			open.add(slug);
			void refresh();
		}
	}

	const active = $derived((servers ?? []).filter((s) => s.drivers.length > 0));
	const quiet = $derived((servers ?? []).filter((s) => s.drivers.length === 0));
	const onTrack = $derived(active.reduce((n, s) => n + s.drivers.length, 0));
	// Our track names when we know the track, else the name the server reports.
	const label = (s: LiveServer) =>
		tracks.get(s.track, s.trackConfig).name === s.track && s.trackName
			? s.trackName
			: tracks.label(s.track, s.trackConfig);

	const conditions = (s: LiveServer) =>
		[
			s.airTemp !== null ? `${s.airTemp}° air` : null,
			s.roadTemp !== null ? `${s.roadTemp}° track` : null
		]
			.filter(Boolean)
			.join(' · ');

	/** The cars on the server with their record here, by display name. */
	const records = (s: LiveServer) =>
		[...new Map(s.drivers.map((d) => [d.carModel, d.car ?? d.carModel])).entries()]
			.map(([model, car]) => ({ car, record: s.records[model] }))
			.filter((r) => r.record);
</script>

{#snippet joinButton(s: LiveServer, small = false)}
	{#if s.join}
		<a
			href={s.join}
			target="_blank"
			rel="external noopener"
			class={[
				'inline-flex items-center gap-1.5 rounded-md border border-primary/60 font-semibold text-primary hover:bg-primary hover:text-primary-foreground',
				small ? 'px-2 py-0.5 text-xs' : 'px-3 py-1.5 text-sm'
			]}
			title="Join with Content Manager"
			data-umami-event="live-join"
			data-umami-event-server={s.slug}
		>
			<LogInIcon class="size-3.5" aria-hidden="true" />Join
		</a>
	{/if}
{/snippet}

{#if servers?.length}
	<section aria-labelledby="live">
		<div class="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
			<h2 id="live" class="flex items-center gap-2 eyebrow">
				{#if active.length}
					<span class="relative flex size-2.5" aria-hidden="true">
						<span
							class="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75 motion-reduce:hidden"
						></span>
						<span class="relative inline-flex size-2.5 rounded-full bg-primary"></span>
					</span>
				{:else}<RadioIcon class="size-4" aria-hidden="true" />{/if}
				Live on the servers
			</h2>
			<span aria-hidden="true" class="h-px min-w-8 flex-1 bg-border"></span>
			<span class="text-sm text-muted-foreground" aria-live="polite">
				{onTrack
					? `${onTrack} ${onTrack === 1 ? 'driver' : 'drivers'} on track`
					: 'Nobody on track right now'}
			</span>
		</div>

		{#if active.length}
			<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each active as s (s.slug)}
					{@const left = timeLeft(s.endsAt, now)}
					{@const done = progress(s, now)}
					{@const expanded = open.has(s.slug)}
					{@const cond = conditions(s)}
					<li
						class={[
							'flex flex-col rounded-lg border border-primary/60 bg-card p-5',
							expanded && 'sm:col-span-2 lg:col-span-3'
						]}
					>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="min-w-0">
								<p class="eyebrow text-primary">
									{[
										s.session,
										s.sessionCount > 1 ? `${s.sessionNumber} of ${s.sessionCount}` : null,
										s.laps ? `${s.laps} laps` : left
									]
										.filter(Boolean)
										.join(' · ')}
								</p>
								<p class="mt-2 text-lg font-bold">{label(s)}</p>
								<p class="text-sm text-muted-foreground">{s.name}</p>
							</div>
							{@render joinButton(s)}
						</div>

						{#if cond || s.weather}
							<p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
								{#if cond}
									<span class="inline-flex items-center gap-1">
										<ThermometerIcon class="size-3.5" aria-hidden="true" />{cond}
									</span>
								{/if}
								{#if s.weather}
									<span class="inline-flex items-center gap-1">
										<CloudSunIcon class="size-3.5" aria-hidden="true" />{s.weather}
									</span>
								{/if}
							</p>
						{/if}

						{#if done !== null}
							{@const lead = Math.max(0, ...s.drivers.map((d) => d.laps))}
							<div class="mt-3">
								<div
									class="h-1.5 overflow-hidden rounded-full bg-muted"
									role="progressbar"
									aria-label="Session progress"
									aria-valuemin={0}
									aria-valuemax={100}
									aria-valuenow={Math.round(done * 100)}
								>
									<div class="h-full bg-primary" style:width="{done * 100}%"></div>
								</div>
								{#if s.laps}
									<p class="mt-1 text-xs text-muted-foreground">
										Lap {Math.min(lead + 1, s.laps)} of {s.laps}
									</p>
								{/if}
							</div>
						{/if}

						{#if !expanded}
							<p class="mt-3 text-sm">
								<strong>{s.drivers.length}</strong>
								{s.drivers.length === 1 ? 'driver' : 'drivers'}:
								{s.drivers
									.slice(0, 4)
									.map((d) => d.context?.displayName ?? d.name)
									.join(', ')}{s.drivers.length > 4 ? ` +${s.drivers.length - 4}` : ''}
							</p>
						{:else}
							<div class="mt-4 overflow-x-auto">
								<table class="w-full text-sm">
									<thead class="text-left text-xs text-muted-foreground">
										<tr>
											<th class="py-1.5 pr-2 font-medium">Pos</th>
											<th class="py-1.5 pr-2 font-medium">Driver</th>
											<th class="hidden py-1.5 pr-2 font-medium md:table-cell">Car</th>
											<th class="px-2 py-1.5 text-right font-medium">Laps</th>
											<th class="py-1.5 pr-2 pl-4 text-right font-medium">Best</th>
											<th class="hidden px-2 py-1.5 text-right font-medium sm:table-cell">Last</th>
											<th class="py-1.5 pl-2 text-right font-medium">Gap</th>
										</tr>
									</thead>
									<tbody>
										{#each s.drivers as d (d.guid)}
											{@const c = d.context}
											{@const name = c?.displayName ?? d.name}
											{@const record = s.records[d.carModel]}
											<tr class="border-t">
												<td class="py-2 pr-2 font-semibold tabular-nums">{d.position}</td>
												<td class="py-2 pr-2">
													<span class="flex flex-wrap items-center gap-1.5">
														<Flag code={c?.nation} class="h-3 w-4" />
														{#if c?.profile}
															<a
																href={driverHref(d.guid)}
																class="font-medium hover:underline"
																data-umami-event="live-driver"
															>
																{name}
															</a>
														{:else}
															<span class="font-medium">{name}</span>
														{/if}
														{#if c?.level}
															<Badge variant="secondary" title="Driver level">L{c.level}</Badge>
														{/if}
														{#if c?.elo}
															<span class="text-xs text-muted-foreground tabular-nums" title="Elo">
																{c.elo}
															</span>
														{/if}
														{#if d.inPits}<Badge variant="outline">Pit</Badge>{/if}
														{#if isNewBest(d)}
															<Badge title="Faster than their best here in our results">
																New PB
															</Badge>
														{/if}
														{#if c?.firstTime}
															<Badge
																variant="outline"
																title="No laps at this track in our results yet"
															>
																First time here
															</Badge>
														{/if}
													</span>
												</td>
												<td class="hidden py-2 pr-2 text-muted-foreground md:table-cell">
													{d.car ?? '–'}
												</td>
												<td class="px-2 py-2 text-right tabular-nums">{d.laps}</td>
												<td
													class={[
														'py-2 pr-2 pl-4 text-right font-mono tabular-nums',
														record && d.bestMs && d.bestMs < record.ms && 'font-bold text-primary'
													]}
													title={record && d.bestMs && d.bestMs < record.ms
														? 'Faster than the lap record'
														: undefined}
												>
													{lapTime(d.bestMs)}
												</td>
												<td
													class="hidden px-2 py-2 text-right font-mono tabular-nums sm:table-cell"
												>
													{lapTime(d.lastMs)}
												</td>
												<td
													class="py-2 pl-2 text-right font-mono text-muted-foreground tabular-nums"
												>
													{d.gap ?? '–'}
												</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
							{#if records(s).length}
								<ul class="mt-3 space-y-1 text-xs text-muted-foreground">
									{#each records(s) as r (r.car)}
										<li class="flex items-center gap-1.5">
											<TrophyIcon class="size-3.5" aria-hidden="true" />
											Lap record, {r.car}:
											<span class="font-mono text-foreground">{lapTime(r.record.ms)}</span>
											{#if r.record.name}by {r.record.name}{/if}
										</li>
									{/each}
								</ul>
							{/if}
						{/if}

						<button
							type="button"
							class="mt-4 inline-flex items-center gap-1 self-start text-sm font-semibold text-primary hover:underline"
							aria-expanded={expanded}
							onclick={() => toggle(s.slug)}
							data-umami-event="live-timing-toggle"
							data-umami-event-server={s.slug}
						>
							{expanded ? 'Hide live timing' : 'Live timing'}
							<ChevronDownIcon
								class={['size-4 transition-transform', expanded && 'rotate-180']}
								aria-hidden="true"
							/>
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		{#if quiet.length}
			<ul class={['flex flex-wrap gap-2 text-sm', active.length && 'mt-4']}>
				{#each quiet as s (s.slug)}
					<li class="flex items-center gap-3 rounded-md border bg-card px-3 py-2">
						<span>
							<span class="font-semibold">{label(s)}</span>
							<span class="text-muted-foreground"> · {s.session} · {s.name}</span>
						</span>
						{@render joinButton(s, true)}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
