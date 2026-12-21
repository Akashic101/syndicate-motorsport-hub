<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { eventOg } from '#lib/og.ts';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import TrophyCase, { type TrophyItem } from '#lib/components/TrophyCase.svelte';
	import { trophyLabel } from '#lib/trophies.ts';
	import { fmt, isSteamId, scoringRules } from '#lib/championships.ts';
	import { day } from '#lib/format.ts';
	import { site } from '#lib/site.ts';
	import { driverHref, eventsHref, sessionHref } from '#lib/links.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());
	const c = $derived(data.championship);

	const STATUS = {
		upcoming: 'Coming up',
		signup: 'Sign-ups open',
		running: 'Running',
		finished: 'Finished'
	} as const;

	// Multi-class championships show one class at a time.
	let picked = $state<string | null>(null);
	const classId = $derived(picked ?? data.classes[0]?.id ?? null);
	const cls = $derived(data.classes.find((x) => x.id === classId));
	const multi = $derived(data.classes.length > 1);

	const standings = $derived(data.standings.filter((s) => s.class_id === classId));
	const teams = $derived(data.teams.filter((t) => t.class_id === classId));
	const raced = $derived(data.rounds.filter((r) => r.done));
	const rules = $derived(
		cls
			? scoringRules(cls, {
					dropWorst: c.ignore_worst_rounds,
					multipliers: data.rounds.map((r) => r.multiplier)
				})
			: []
	);
	const champion = $derived(c.status === 'finished' ? standings[0] : undefined);
	// The trophies for P1 to P3, with who won them (in the class shown) once it's finished.
	const trophies = $derived(
		data.trophies.map((t): TrophyItem => {
			const holder =
				c.status === 'finished' ? standings.find((s) => s.standing === t.position) : undefined;
			return {
				key: t.id,
				modelUrl: t.modelUrl,
				position: t.position,
				label: trophyLabel({ position: t.position, championship: c }),
				title: holder?.driver_name ?? 'Still to be won',
				subtitle: holder?.team_name ?? undefined,
				links:
					holder && isSteamId(holder.driver_guid)
						? [{ href: driverHref(holder.driver_guid), label: `${holder.driver_name}'s profile` }]
						: []
			};
		})
	);
	const podium = (p: number) =>
		p === 1 ? 'text-primary' : p === 2 ? 'text-foreground' : 'text-muted-foreground';
</script>

<svelte:head>
	<title>{c.name} · Championships · Syndicate Motorsport</title>
</svelte:head>
<Seo
	title={c.name}
	description="{c.name}: standings, points and results of all {data.rounds.length} rounds."
	image={eventOg(c.slug, Date.parse(c.updated_at))}
/>

<a
	href={eventsHref()}
	class="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
>
	<ArrowLeftIcon class="size-3.5" />Events &amp; leagues
</a>

<!-- The poster is always upright: beside the title on small screens, atop the sidebar on wide ones. -->
{#snippet poster(cls: string)}
	{#if c.poster_url}
		<a
			data-umami-event="championship-poster"
			data-umami-event-championship={c.slug}
			href={c.poster_url}
			target="_blank"
			rel="external noopener"
			class={cls}
			title="Open the full poster"
		>
			<img
				src={c.poster_url}
				alt="Poster of {c.name}"
				loading="lazy"
				class="h-auto w-full rounded-lg border shadow-sm"
			/>
		</a>
	{/if}
{/snippet}

<div class={['mb-12', c.poster_url && 'grid gap-8 sm:grid-cols-[minmax(0,1fr)_12rem] lg:block']}>
	<header class="max-w-3xl">
		<p class="eyebrow text-primary">
			{STATUS[c.status as keyof typeof STATUS] ?? c.status}{#if c.season > 1}
				· season {c.season}{/if}
		</p>
		<h1 class="mt-3 display text-4xl sm:text-5xl">{c.name}</h1>
		<p class="mt-3 text-muted-foreground">
			{#if c.start_date}{day(c.start_date)}{#if c.end_date}
					– {day(c.end_date)}{/if} ·
			{/if}{data.rounds.length || c.round_count || 0} rounds{#if raced.length < data.rounds.length}
				({raced.length} raced){/if}{#if multi}
				· {data.classes.length} classes{/if}
		</p>
		{#if champion}
			<p class="mt-4 text-lg">
				Champion{multi ? ` (${cls?.name})` : ''}:
				{#if isSteamId(champion.driver_guid)}<a
						class="font-bold text-primary hover:underline"
						href={driverHref(champion.driver_guid)}
					>
						{champion.driver_name}
					</a>{:else}<strong class="text-primary">{champion.driver_name}</strong>{/if}
				with {fmt(champion.points)} points
			</p>
		{/if}
		{#if c.description}<p class="mt-4 text-lg text-muted-foreground">{c.description}</p>{/if}
		<div class="mt-6 flex flex-wrap gap-3">
			{#if c.sign_up_url && c.status !== 'finished' && c.status !== 'running'}
				<a
					data-umami-event="championship-sign-up"
					data-umami-event-championship={c.slug}
					href={c.sign_up_url}
					rel="external noopener"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90"
				>
					Sign up
				</a>
			{/if}
			{#if c.info_url}
				<a
					data-umami-event="championship-info"
					data-umami-event-championship={c.slug}
					href={c.info_url}
					rel="external noopener"
					class="inline-flex min-h-11 items-center rounded-md border border-input px-5 font-bold hover:border-primary"
				>
					{c.info_url === site.rulebook ? 'Rulebook' : 'Event info'}
				</a>
			{/if}
			{#if c.info_url !== site.rulebook}
				<a
					data-umami-event="rulebook"
					data-umami-event-place="championship"
					href={site.rulebook}
					rel="external noopener"
					class="inline-flex min-h-11 items-center rounded-md border border-input px-5 font-bold hover:border-primary"
				>
					Rulebook
				</a>
			{/if}
		</div>
	</header>
	{@render poster('w-56 justify-self-start sm:w-full lg:hidden')}
</div>

{#if multi}
	<div role="group" aria-label="Class" class="mb-8 flex flex-wrap gap-2">
		{#each data.classes as k (k.id)}
			<button
				data-umami-event="championship-class"
				data-umami-event-class={k.name || k.id}
				type="button"
				aria-pressed={k.id === classId}
				onclick={() => (picked = k.id)}
				class={[
					'inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold',
					k.id === classId ? 'border-primary bg-primary/10 text-primary' : 'hover:border-primary'
				]}
			>
				{#if k.color}<span
						class="size-2.5 rounded-full"
						style:background-color={k.color}
						aria-hidden="true"
					></span>{/if}
				{k.name || 'Class'}
			</button>
		{/each}
	</div>
{/if}

{#if trophies.length}
	<section aria-labelledby="trophies" class="mb-12">
		<div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
			<h2 id="trophies" class="eyebrow">Trophies</h2>
		</div>
		<div class="max-w-xl">
			<TrophyCase label="Trophies of {c.name}" {trophies} />
		</div>
	</section>
{/if}

<div class="grid gap-14 lg:grid-cols-[minmax(0,1fr)_340px]">
	<div class="min-w-0 space-y-14">
		<section aria-labelledby="standings">
			<SectionTitle
				id="standings"
				title={multi ? `Driver standings · ${cls?.name}` : 'Driver standings'}
			/>
			{#if standings.length}
				<div class="overflow-x-auto rounded-lg border bg-card">
					<table class="w-full text-sm">
						<thead>
							<tr class="text-left text-xs tracking-widest text-muted-foreground uppercase">
								<th class="px-3 py-3 font-bold">Pos</th>
								<th class="px-3 py-3 font-bold">Driver</th>
								{#each data.rounds as r (r.number)}
									<th
										class="hidden px-1.5 py-3 text-center font-bold xl:table-cell"
										title="Round {r.number}: {tracks.label(r.track, r.config)}"
									>
										R{r.number}
									</th>
								{/each}
								<th class="px-3 py-3 text-right font-bold">Wins</th>
								<th class="hidden px-3 py-3 text-right font-bold sm:table-cell">Podiums</th>
								<th class="px-3 py-3 text-right font-bold">Points</th>
							</tr>
						</thead>
						<tbody>
							{#each standings as s (s.driver_guid)}
								<tr class="border-t">
									<td class={['px-3 py-2.5 display num', podium(s.standing)]}>{s.standing}</td>
									<td class="px-3 py-2.5">
										{#if isSteamId(s.driver_guid)}<a
												class="font-semibold hover:text-primary"
												href={driverHref(s.driver_guid)}
											>
												{s.driver_name}
											</a>{:else}<span class="font-semibold">{s.driver_name}</span>{/if}
										{#if s.team_name && s.team_name !== s.driver_name}<span
												class="block text-xs text-muted-foreground"
											>
												{s.team_name}
											</span>{/if}
									</td>
									{#each data.rounds as r (r.number)}
										{@const p = s.round_points[String(r.number)]}
										{@const dropped = s.dropped_rounds.includes(r.number)}
										<td
											class={[
												'hidden px-1.5 py-2.5 text-center num xl:table-cell',
												p === undefined && 'text-muted-foreground/50',
												dropped && 'text-muted-foreground line-through'
											]}
											title={dropped ? 'Dropped round' : undefined}
										>
											{p === undefined ? '–' : fmt(p)}
										</td>
									{/each}
									<td class="px-3 py-2.5 text-right num">{s.wins}</td>
									<td class="hidden px-3 py-2.5 text-right num sm:table-cell">{s.podiums}</td>
									<td class="px-3 py-2.5 text-right font-bold num">
										{fmt(s.points)}
										{#if s.penalty}<span
												class="block text-xs font-normal text-destructive"
												title="Penalty points"
											>
												−{fmt(s.penalty)} pen.
											</span>{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<p class="mt-2 text-xs text-muted-foreground">
					<span class="hidden xl:inline">
						Points per round; struck through: dropped rounds.&nbsp;
					</span>Same standings as on the race server.
				</p>
			{:else}
				<p class="text-muted-foreground">
					No results yet. Standings appear as soon as the first round is raced.
				</p>
			{/if}
		</section>

		{#if teams.length}
			<section aria-labelledby="teams">
				<SectionTitle id="teams" title="Team standings" />
				<ol class="divide-y rounded-lg border bg-card">
					{#each teams as t (t.team_name)}
						<li class="flex items-center gap-4 px-4 py-3">
							<span class={['w-8 display num', podium(t.standing)]}>{t.standing}</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate font-semibold">{t.team_name}</span>
								<span class="text-xs text-muted-foreground">
									{t.drivers}
									{t.drivers === 1 ? 'driver' : 'drivers'} · {t.wins}
									{t.wins === 1 ? 'win' : 'wins'} · {t.podiums}
									{t.podiums === 1 ? 'podium' : 'podiums'}
								</span>
							</span>
							<span class="w-16 text-right font-bold num">{fmt(t.points)}</span>
						</li>
					{/each}
				</ol>
			</section>
		{/if}

		<section aria-labelledby="rounds">
			<SectionTitle id="rounds" title="Rounds" />
			{#if data.rounds.length}
				<ol class="grid gap-4 md:grid-cols-2">
					{#each data.rounds as r (r.number)}
						<li class="rounded-lg border bg-card p-4">
							<p
								class="flex flex-wrap items-center gap-x-2 text-xs font-bold text-primary uppercase"
							>
								Round {r.number}{#if r.date}<span class="text-muted-foreground">
										· {day(r.date)}
									</span>{/if}
								{#if r.multiplier === 0}
									<span
										class="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground normal-case"
									>
										doesn’t count
									</span>
								{:else if r.multiplier !== 1}
									<span class="rounded bg-primary/15 px-1.5 py-0.5 normal-case">
										×{fmt(r.multiplier)} points
									</span>
								{/if}
							</p>
							<p class="mt-1 font-semibold">{tracks.label(r.track, r.config)}</p>
							{#if r.name && !r.name
									.toLowerCase()
									.startsWith(tracks.label(r.track, r.config).toLowerCase())}
								<p class="text-sm text-muted-foreground">{r.name}</p>
							{/if}
							{#if r.sessions.length}
								<ul class="mt-3 space-y-2">
									{#each r.sessions as s (s.key)}
										{@const pod = s.podium.find((x) => x.class_id === classId)?.drivers ?? []}
										<li class="text-sm">
											<div class="flex items-center justify-between gap-2">
												<span
													class="text-xs font-bold tracking-widest text-muted-foreground uppercase"
												>
													{s.label}
												</span>
												{#if s.href}<a
														class="text-xs font-semibold hover:text-primary"
														href={sessionHref(s.href.server, s.href.file)}
													>
														Full results →
													</a>{/if}
											</div>
											{#if pod.length}
												<ol class="mt-1">
													{#each pod as d (d.guid)}
														<li class="flex gap-2">
															<span class={['w-5 font-bold num', podium(d.position)]}>
																{d.position}
															</span>
															{#if isSteamId(d.guid)}<a
																	class="truncate hover:text-primary"
																	href={driverHref(d.guid)}
																>
																	{d.name}
																</a>{:else}<span class="truncate">{d.name}</span>{/if}
														</li>
													{/each}
												</ol>
											{:else}
												<p class="text-muted-foreground">No classified finishers.</p>
											{/if}
										</li>
									{/each}
								</ul>
							{:else if !r.done}
								<p class="mt-2 text-sm text-muted-foreground">Not raced yet.</p>
							{/if}
						</li>
					{/each}
				</ol>
			{:else}
				<p class="text-muted-foreground">No rounds yet.</p>
			{/if}
		</section>
	</div>

	<aside class="space-y-6">
		{@render poster('hidden lg:block')}
		{#if rules.length}
			<section aria-labelledby="scoring" class="rounded-lg border bg-card p-5">
				<h2 id="scoring" class="eyebrow">How points work{multi ? ` · ${cls?.name}` : ''}</h2>
				<ul class="mt-3 space-y-2 text-sm">
					{#each rules as rule (rule)}
						<li class="flex gap-2">
							<span class="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true"
							></span>{rule}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</aside>
</div>
