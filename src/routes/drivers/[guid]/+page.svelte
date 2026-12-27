<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { driverOg } from '#lib/og.ts';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { page } from '$app/state';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import LinkIcon from '@lucide/svelte/icons/link';
	import Flag from '#lib/components/Flag.svelte';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import TrophyCase, { type TrophyItem } from '#lib/components/TrophyCase.svelte';
	import { trophyLabel, type Trophy } from '#lib/trophies.ts';
	import { shareLabel, type AchievementTile } from '#lib/achievements.ts';
	import {
		LICENCES,
		licence,
		licenceNote,
		rankLabel,
		SAFETY_RATINGS,
		safetyColour
	} from '#lib/ratings.ts';
	import { day, lapTime, number } from '#lib/format.ts';
	import { nation } from '#lib/nations.ts';
	import { WRAPPED_YEAR } from '#lib/wrapped.ts';
	import {
		carHref,
		championshipHref,
		compareHref,
		driversHref,
		driverWrappedHref,
		sessionHref,
		trackHref
	} from '#lib/links.ts';
	import { getCarNames } from '#lib/cars.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import { formatXp, levelProgress, XP_SOURCES, type XpSource } from '#lib/levels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const getCars = getCarNames();
	const carNames = $derived(getCars());
	const trackNames = getTrackNames();

	function trophyItem(t: Trophy): TrophyItem {
		return {
			key: t.id,
			modelUrl: t.modelUrl,
			position: t.position,
			label: trophyLabel(t),
			title: t.championship.name,
			subtitle: t.championship.endDate?.slice(0, 4),
			links: [{ href: championshipHref(t.championship.slug), label: 'Championship standings' }]
		};
	}
	const tracks = $derived(trackNames());
	const lp = $derived(!data.private && data.xp ? levelProgress(data.xp.total) : null);

	/** What one XP entry was for, in a few words. */
	function xpLabel(e: NonNullable<typeof data.xp>['recent'][number]): string {
		const d = e.detail;
		const where = e.session ? tracks.label(e.session.track_name, e.session.track_config) : '';
		if (e.source === 'race' && d.pole) return `Pole position · ${where}`;
		if (e.source === 'race')
			return `Race · ${where}${d.classified ? ` · P${String(d.place)}` : ' · not classified'}`;
		if (e.source === 'practice') return `Practice · ${String(d.clean_laps)} clean laps`;
		if (e.source === 'championship')
			return `${e.championship?.name ?? 'Championship'}${d.standing && d.result ? ` · P${String(d.standing)}` : ''}`;
		if (e.source === 'achievement') return `Achievement · ${e.achievement ?? ''}`;
		if (e.source === 'game')
			return `Track of the Day · ${d.solved ? `solved in ${String(d.guesses)}` : 'not solved'}`;
		return d.rating ? 'Rated a race' : 'Filled in their profile';
	}

	let allRaces = $state(false);
	let allBests = $state(false);
	let copied = $state(false);

	async function copyLink() {
		await navigator.clipboard.writeText(page.url.href);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	const unlockedCount = $derived(
		data.private ? 0 : data.achievements.filter((a) => a.unlocked).length
	);

	function tileTitle(a: AchievementTile) {
		return a.unlocked || a.secret ? a.name : `${a.name} (locked)`;
	}

	const longDate = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
</script>

<svelte:head>
	<title>{data.name} · Drivers · Syndicate Motorsport</title>
	{#if data.private}<meta name="robots" content="noindex" />{/if}
</svelte:head>
{#if data.private}
	<Seo title={data.name} description="Driver at Syndicate Motorsport" image={driverOg(data.guid)} />
{:else}
	<Seo
		title={data.name}
		description={[
			lp ? `Level ${lp.level} ${lp.title}` : null,
			`${data.driver.races ?? 0} races`,
			`${data.driver.wins ?? 0} wins`,
			`${data.driver.podiums ?? 0} podiums`
		]
			.filter(Boolean)
			.join(' · ')}
		image={driverOg(data.guid, data.driver.races, lp?.level)}
	/>
{/if}

<a
	href={driversHref()}
	class="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
>
	<ArrowLeftIcon class="size-3.5" />All drivers
</a>

{#if data.private}
	<h1 class="display text-4xl sm:text-5xl">{data.name}</h1>
	<p class="mt-4 max-w-xl text-muted-foreground">
		This driver keeps their profile private. Their results still appear in the race results.
	</p>
{:else}
	{@const d = data.driver}
	{@const c = data.career}
	{@const r = data.rating}
	{@const lic = licence(r?.license)}
	{@const safety = safetyColour(r?.safety_rating)}
	{@const place = r ? rankLabel(r.rank, r.rated_drivers, r.percentile_rank) : null}
	<header class="mb-10">
		<p class="text-sm text-muted-foreground">
			{#if nation(data.nation)}<Flag code={data.nation} class="mr-0.5 h-[1.1em]" /> ·{/if}
			racing with us since {d.first_seen ? longDate.format(new Date(d.first_seen)) : '–'}
		</p>
		<h1 class="mt-3 display text-4xl sm:text-6xl">{data.name}</h1>
		{#if data.bio}
			<p class="mt-4 max-w-2xl text-lg whitespace-pre-line text-muted-foreground">{data.bio}</p>
		{/if}
		{#if data.links.length}
			<ul aria-label="{data.name} elsewhere" class="mt-4 flex flex-wrap gap-2">
				{#each data.links as l (l.label)}
					<li>
						<a
							data-umami-event="driver-social-link"
							data-umami-event-network={l.label}
							href={l.url}
							rel="external noopener nofollow ugc"
							target="_blank"
							class="inline-flex min-h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm hover:border-primary"
						>
							<strong>{l.label}</strong>
							{#if l.label !== 'Steam'}<span class="text-muted-foreground">{l.handle}</span>{/if}
							<ExternalLinkIcon class="size-3.5 text-muted-foreground" />
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if data.hardware.length}
			<!-- Folded away by default: it's detail for the curious, not the headline. -->
			<details class="group mt-4 max-w-2xl rounded-lg border bg-card">
				<summary
					class="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden"
					data-umami-event="driver-hardware-toggle"
				>
					<ChevronRightIcon
						class="size-4 text-muted-foreground transition-transform group-open:rotate-90"
					/>
					Hardware
					<span class="text-sm font-normal text-muted-foreground">
						· {data.hardware.map((g) => g.group).join(' and ')}
					</span>
				</summary>
				<div class="grid gap-5 border-t px-4 py-4 sm:grid-cols-2">
					{#each data.hardware as g (g.group)}
						<div>
							<h2 class="eyebrow text-muted-foreground">{g.group}</h2>
							<dl class="mt-2 space-y-1.5 text-sm">
								{#each g.items as item (item.label)}
									<div class="flex gap-3">
										<dt class="w-28 shrink-0 text-muted-foreground">{item.label}</dt>
										<dd class="min-w-0 break-words">{item.value}</dd>
									</div>
								{/each}
							</dl>
						</div>
					{/each}
				</div>
			</details>
		{/if}
		{#if lp && data.xp}
			<div class="mt-5 max-w-md">
				<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<span class="display text-3xl num">Level {lp.level}</span>
					<span class="font-semibold text-primary">
						{lp.title}{#if lp.stars}
							<span aria-label="{lp.stars} stars">{' ★'.repeat(lp.stars)}</span>{/if}
					</span>
					<span class="text-sm text-muted-foreground">
						{formatXp(lp.xp)} · #{number(data.xp.place)} of all drivers
					</span>
				</div>
				<div
					class="mt-2 h-2 overflow-hidden rounded-full bg-secondary"
					role="progressbar"
					aria-label="Progress to level {lp.level + 1}"
					aria-valuemin={0}
					aria-valuemax={lp.span}
					aria-valuenow={lp.into}
				>
					<div class="h-full rounded-full bg-primary" style:width="{lp.fraction * 100}%"></div>
				</div>
				<p class="mt-1 text-xs text-muted-foreground num">
					{formatXp(lp.toNext)} to level {lp.level + 1}
				</p>
			</div>
			<details class="group mt-3 max-w-2xl rounded-lg border bg-card">
				<summary
					class="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden"
					data-umami-event="driver-xp-toggle"
				>
					<ChevronRightIcon
						class="size-4 text-muted-foreground transition-transform group-open:rotate-90"
					/>
					Where the XP comes from
				</summary>
				<div class="grid gap-6 border-t px-4 py-4 sm:grid-cols-2">
					<div>
						<h2 class="eyebrow text-muted-foreground">By source</h2>
						<ul class="mt-3 space-y-2.5 text-sm">
							{#each Object.entries(XP_SOURCES) as [key, label] (key)}
								{@const amount = data.xp.bySource[key as XpSource]}
								{#if amount > 0}
									<li>
										<div class="flex justify-between gap-3">
											<span>{label}</span>
											<span class="text-muted-foreground num">{formatXp(amount)}</span>
										</div>
										<div class="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
											<div
												class="h-full rounded-full bg-primary/70"
												style:width="{(amount / lp.xp) * 100}%"
											></div>
										</div>
									</li>
								{/if}
							{/each}
						</ul>
					</div>
					<div>
						<h2 class="eyebrow text-muted-foreground">Latest</h2>
						<ul class="mt-3 space-y-2 text-sm">
							{#each data.xp.recent as e, i (i)}
								<li class="flex gap-3">
									<span class="w-20 shrink-0 font-semibold text-primary num">
										+{formatXp(e.xp)}
									</span>
									<span class="min-w-0">
										{#if e.session?.server?.slug && e.session.file_name && e.source !== 'community'}
											<a
												class="hover:text-primary"
												href={sessionHref(e.session.server.slug, e.session.file_name)}
											>
												{xpLabel(e)}
											</a>
										{:else if e.championship}
											<a class="hover:text-primary" href={championshipHref(e.championship.slug)}>
												{xpLabel(e)}
											</a>
										{:else}
											{xpLabel(e)}
										{/if}
										<span class="block text-xs text-muted-foreground">{day(e.date)}</span>
									</span>
								</li>
							{/each}
						</ul>
					</div>
				</div>
			</details>
		{/if}
		{#if r?.elo != null}
			<div class="mt-5 flex flex-wrap items-center gap-2.5">
				<span class="inline-flex items-baseline gap-2 rounded-md border bg-card px-3.5 py-1.5">
					<span class="text-xs font-bold tracking-widest text-muted-foreground">ELO</span>
					<span class="display text-xl num">{r.elo}</span>
					{#if place}
						<span class="text-sm text-muted-foreground">
							{[`${place.rank} ${place.of}`, place.top].filter(Boolean).join(' · ')}
						</span>
					{/if}
				</span>
				{#if lic}
					<span
						class="inline-flex min-h-9 items-center rounded-md border px-3.5 text-sm font-bold"
						style:color={lic.colour}
						style:border-color={lic.colour}
						style:background-color="{lic.colour}1f"
					>
						{lic.name} licence
					</span>
				{/if}
				{#if safety}
					<span
						class="inline-flex min-h-9 items-center rounded-md border px-3.5 text-sm font-bold"
						style:color={safety}
						style:border-color="{safety}80"
						style:background-color="{safety}26"
					>
						Safety rating {r.safety_rating}
					</span>
				{/if}
			</div>
		{/if}
		{#if data.showcase.length}
			<ul aria-label="Showcased achievements" class="mt-7 flex flex-wrap gap-x-5 gap-y-4">
				{#each data.showcase as a (a.key)}
					<li class="w-24 text-center sm:w-28">
						{#if a.icon}
							<img src={a.icon} alt="" width="72" height="72" class="mx-auto size-16 sm:size-18" />
						{/if}
						<strong class="mt-2 block text-[13px] leading-tight">{a.name}</strong>
						<span class="text-xs text-muted-foreground">{shareLabel(a.share)} have it</span>
					</li>
				{/each}
			</ul>
		{/if}
		<div class="mt-6 flex flex-wrap gap-3">
			<a
				data-umami-event="driver-compare"
				href={compareHref(data.guid)}
				class="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90"
			>
				Compare with another driver
			</a>
			{#if data.wrappedShared}
				<a
					data-umami-event="driver-wrapped"
					href={driverWrappedHref(data.guid)}
					class="inline-flex min-h-11 items-center rounded-md border border-primary px-5 font-bold text-primary hover:bg-primary/10"
				>
					Wrapped {WRAPPED_YEAR}
				</a>
			{/if}
			<button
				data-umami-event="driver-copy-link"
				type="button"
				onclick={copyLink}
				class="inline-flex min-h-11 items-center gap-2 rounded-md border border-input px-5 font-bold hover:border-primary"
			>
				<LinkIcon class="size-4" />{copied ? 'Link copied' : 'Copy profile link'}
			</button>
		</div>
	</header>

	<section
		aria-label="Career stats"
		class="mb-14 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 lg:grid-cols-6"
	>
		{#each [{ v: number(c.races), l: 'races' }, { v: number(c.wins), l: 'wins' }, { v: number(c.podiums), l: 'podiums' }, { v: number(d.poles), l: 'poles' }, { v: number(d.laps), l: 'laps' }, { v: d.laps ? `${Math.round(((d.clean_laps ?? 0) / d.laps) * 100)}%` : '–', l: 'clean laps' }] as s (s.l)}
			<div class="bg-card p-5">
				<p class="display text-3xl num">{s.v}</p>
				<p class="mt-1 text-sm text-muted-foreground">{s.l}</p>
			</div>
		{/each}
	</section>

	{#if data.trophies.showcase.length}
		<section aria-labelledby="trophies" class="-mt-6 mb-14">
			<div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
				<h2 id="trophies" class="eyebrow">Trophy case</h2>
			</div>
			<TrophyCase label="Trophy case" trophies={data.trophies.showcase.map(trophyItem)} />
			{#if data.trophies.rest.length}
				<details class="mt-4">
					<summary class="cursor-pointer font-bold text-primary">
						All trophies ({data.trophies.showcase.length + data.trophies.rest.length})
					</summary>
					<div class="mt-3">
						<TrophyCase
							label="More trophies"
							size="sm"
							trophies={data.trophies.rest.map(trophyItem)}
						/>
					</div>
				</details>
			{/if}
		</section>
	{/if}

	<div class="grid gap-14 lg:grid-cols-[minmax(0,1fr)_360px]">
		<div class="min-w-0 space-y-14">
			{#if r?.elo != null}
				<section aria-label="Ratings" class="grid gap-4 sm:grid-cols-3">
					<div class="rounded-lg border bg-card p-5">
						<h2 class="eyebrow text-muted-foreground">Skill rating (ELO)</h2>
						<p class="mt-2 display text-4xl num">{r.elo}</p>
						<dl class="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm num">
							{#if place}
								<dt class="text-muted-foreground">Rank</dt>
								<dd>{place.rank} {place.of}</dd>
							{/if}
							{#if r.peak_elo != null}
								<dt class="text-muted-foreground">Peak</dt>
								<dd>{r.peak_elo}</dd>
							{/if}
							{#if r.start_elo != null}
								<dt class="text-muted-foreground">Started at</dt>
								<dd>{r.start_elo}</dd>
							{/if}
						</dl>
					</div>
					{#if lic}
						<div class="rounded-lg border bg-card p-5">
							<h2 class="eyebrow text-muted-foreground">Licence</h2>
							<p class="mt-2 display text-3xl" style:color={lic.colour}>{lic.name}</p>
							<ol aria-label="Licences" class="mt-4 flex gap-1">
								{#each LICENCES as l (l.name)}
									{@const on = l.name === lic.name}
									<li
										class="flex-1 rounded border py-1.5 text-center text-[11px] font-bold"
										style:color={on ? '#0a0e13' : l.colour}
										style:background-color={on ? l.colour : 'transparent'}
										style:border-color={on ? l.colour : undefined}
										aria-current={on ? 'true' : undefined}
									>
										{l.name}
									</li>
								{/each}
							</ol>
							<p class="mt-2.5 text-sm text-muted-foreground">{licenceNote(lic.name, r.elo)}</p>
						</div>
					{/if}
					{#if safety}
						<div class="rounded-lg border bg-card p-5">
							<h2 class="eyebrow text-muted-foreground">Safety rating</h2>
							<p class="mt-2 display text-3xl" style:color={safety}>{r.safety_rating}</p>
							<ol aria-label="Safety ratings, best first" class="mt-4 flex gap-1">
								{#each SAFETY_RATINGS as s (s.name)}
									{@const on = s.name === r.safety_rating}
									<li
										class="flex-1 rounded border py-1.5 text-center text-xs font-bold"
										style:color={on ? '#0a0e13' : s.colour}
										style:background-color={on ? s.colour : 'transparent'}
										style:border-color={on ? s.colour : undefined}
										aria-current={on ? 'true' : undefined}
									>
										{s.name}
									</li>
								{/each}
							</ol>
							<p class="mt-2.5 text-sm text-muted-foreground">
								Based on contacts per minute of driving
							</p>
						</div>
					{/if}
				</section>
			{/if}

			<section aria-labelledby="recent-races">
				<SectionTitle id="recent-races" title="Recent races" />
				<div class="overflow-x-auto rounded-lg border bg-card">
					<table class="w-full text-sm">
						<thead>
							<tr class="text-left text-xs tracking-widest text-muted-foreground uppercase">
								<th class="px-4 py-3 font-bold">Date</th>
								<th class="px-4 py-3 font-bold">Event · track</th>
								<th class="px-4 py-3 text-right font-bold">Grid</th>
								<th class="px-4 py-3 text-right font-bold">Finish</th>
							</tr>
						</thead>
						<tbody>
							{#each allRaces ? data.recent : data.recent.slice(0, 8) as r (r.sessionId)}
								<tr class="border-t">
									<td class="px-4 py-3 whitespace-nowrap text-muted-foreground num">
										{day(r.date)}
									</td>
									<td class="px-4 py-3">
										<a
											class="font-semibold hover:text-primary"
											href={sessionHref(r.server, r.file)}
										>
											{r.event || 'Race'}
										</a>
										<div class="text-xs text-muted-foreground">
											{tracks.label(r.track, r.config)} · {carNames.get(r.car)}
										</div>
									</td>
									<td class="px-4 py-3 text-right text-muted-foreground num">
										{r.grid ? `P${r.grid}` : '–'}
									</td>
									<td class="px-4 py-3 text-right font-bold num">
										{#if r.disqualified}<span class="text-destructive">DSQ</span>
										{:else if !r.classified}<span class="text-muted-foreground">DNF</span>
										{:else}<span class={r.position <= 3 ? 'text-primary' : ''}>
												P{r.position}
											</span><span class="font-normal text-muted-foreground">/{r.field}</span>{/if}
									</td>
								</tr>
							{:else}
								<tr>
									<td colspan="4" class="px-4 py-10 text-center text-muted-foreground">
										No races yet.
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#if data.recent.length > 8}
					<button
						data-umami-event="driver-toggle-races"
						data-umami-event-show={allRaces ? 'fewer' : 'all'}
						type="button"
						class="mt-3 text-sm font-semibold text-primary hover:underline"
						onclick={() => (allRaces = !allRaces)}
					>
						{allRaces ? 'Show fewer' : `Show the last ${data.recent.length}`}
					</button>
				{/if}
			</section>

			<section aria-labelledby="best-laps">
				<SectionTitle id="best-laps" title="Personal bests">
					<span class="text-sm text-muted-foreground">
						{number(data.bestCount)} track and car combinations
					</span>
				</SectionTitle>
				<div class="overflow-x-auto rounded-lg border bg-card">
					<table class="w-full text-sm">
						<thead>
							<tr class="text-left text-xs tracking-widest text-muted-foreground uppercase">
								<th class="px-4 py-3 font-bold">Track</th>
								<th class="px-4 py-3 font-bold">Car</th>
								<th class="px-4 py-3 text-right font-bold">Best lap</th>
								<th class="px-4 py-3 text-right font-bold">Set</th>
							</tr>
						</thead>
						<tbody>
							{#each allBests ? data.bests : data.bests.slice(0, 8) as b (`${b.track_name}|${b.track_config}|${b.car_model}`)}
								<tr class="border-t">
									<td class="px-4 py-3">
										<a
											class="font-semibold hover:text-primary"
											href={trackHref(b.track_name ?? '', {
												config: b.track_config,
												car: b.car_model
											})}
										>
											{tracks.label(b.track_name ?? '', b.track_config)}
										</a>
									</td>
									<td class="px-4 py-3 text-muted-foreground">
										{#if carNames.has(b.car_model)}<a
												class="hover:text-foreground"
												href={carHref(b.car_model ?? '')}
											>
												{carNames.get(b.car_model)}
											</a>{:else}{carNames.get(b.car_model)}{/if}
									</td>
									<td class="px-4 py-3 text-right font-bold num">{lapTime(b.lap_time_ms)}</td>
									<td class="px-4 py-3 text-right whitespace-nowrap text-muted-foreground num">
										{day(b.date)}
									</td>
								</tr>
							{:else}
								<tr>
									<td colspan="4" class="px-4 py-10 text-center text-muted-foreground">
										No clean laps recorded.
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#if data.bests.length > 8}
					<button
						data-umami-event="driver-toggle-bests"
						data-umami-event-show={allBests ? 'fewer' : 'all'}
						type="button"
						class="mt-3 text-sm font-semibold text-primary hover:underline"
						onclick={() => (allBests = !allBests)}
					>
						{allBests ? 'Show fewer' : `Show the latest ${data.bests.length}`}
					</button>
				{/if}
			</section>
		</div>

		<aside class="space-y-10">
			{#if data.achievements.length}
				<section aria-labelledby="achievements" class="rounded-lg border bg-card p-5">
					<div class="flex items-baseline justify-between gap-3">
						<h2 id="achievements" class="eyebrow">Achievements</h2>
						<span class="text-sm text-muted-foreground num">
							{unlockedCount} of {data.achievements.length} unlocked
						</span>
					</div>
					<ul class="mt-4 grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1.5">
						{#each data.achievements as a (a.key)}
							<li title={tileTitle(a)}>
								{#if a.icon}
									<img
										src={a.icon}
										alt={tileTitle(a)}
										width="48"
										height="48"
										loading="lazy"
										class={['aspect-square w-full', !a.unlocked && 'opacity-30 grayscale']}
									/>
								{:else}
									<span
										role="img"
										aria-label={tileTitle(a)}
										class="grid aspect-square w-full place-items-center rounded-full border border-dashed font-bold text-muted-foreground"
									>
										?
									</span>
								{/if}
							</li>
						{/each}
					</ul>
					<!-- The list explains each icon: names, what it takes, and on phones where hovering isn't possible. -->
					<details class="mt-4">
						<summary class="cursor-pointer font-bold text-primary">All achievements</summary>
						<ul class="mt-2 divide-y">
							{#each data.achievements as a (a.key)}
								<li class="flex gap-3 py-2.5">
									{#if a.icon}
										<img
											src={a.icon}
											alt=""
											width="40"
											height="40"
											loading="lazy"
											class={['size-10 shrink-0', !a.unlocked && 'opacity-30 grayscale']}
										/>
									{:else}
										<span
											aria-hidden="true"
											class="grid size-10 shrink-0 place-items-center rounded-full border border-dashed font-bold text-muted-foreground"
										>
											?
										</span>
									{/if}
									<div class="min-w-0">
										<p class="leading-tight font-bold">{a.name}</p>
										<p class="text-sm text-muted-foreground">{a.description}</p>
										<p class="mt-0.5 text-xs text-muted-foreground">
											{a.unlockedAt ? `Unlocked ${day(a.unlockedAt)}` : 'Locked'} ·
											{shareLabel(a.share)} of drivers have it
										</p>
									</div>
								</li>
							{/each}
						</ul>
					</details>
				</section>
			{/if}

			<section aria-labelledby="seasons" class="rounded-lg border bg-card p-5">
				<h2 id="seasons" class="mb-3 eyebrow">Season by season</h2>
				<table class="w-full text-sm">
					<thead>
						<tr class="text-xs text-muted-foreground uppercase">
							<th class="py-2 text-left font-bold">Year</th>
							<th class="py-2 text-right font-bold">Races</th>
							<th class="py-2 text-right font-bold">Wins</th>
							<th class="py-2 text-right font-bold">Podiums</th>
						</tr>
					</thead>
					<tbody>
						{#each data.seasons as s (s.year)}
							<tr class="border-t">
								<td class="py-2 font-bold num">{s.year}</td>
								<td class="py-2 text-right num">{s.races}</td>
								<td class="py-2 text-right num">{s.wins}</td>
								<td class="py-2 text-right num">{s.podiums}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<p class="mt-4 text-xs text-muted-foreground">
					{[
						c.avgFinish !== null && `Average finish P${c.avgFinish.toFixed(1)}`,
						c.placesGained !== null &&
							`${c.placesGained >= 0 ? '+' : '−'}${Math.abs(c.placesGained).toFixed(2)} places per race from the grid`
					]
						.filter(Boolean)
						.join(' · ')}
				</p>
			</section>

			{#if data.championships.length}
				<section aria-labelledby="championships" class="rounded-lg border bg-card p-5">
					<h2 id="championships" class="eyebrow">Championships</h2>
					<p class="mt-1 mb-3 text-xs text-muted-foreground">
						With the team name used in each championship.
					</p>
					<ul class="divide-y">
						{#each data.championships as ch (ch.id)}
							<li class="flex items-center justify-between gap-3 py-2.5">
								<div class="min-w-0">
									<a class="font-semibold hover:text-primary" href={championshipHref(ch.slug)}>
										{ch.name}{ch.season > 1 ? ` · S${ch.season}` : ''}
									</a>
									{#if ch.team_name}<p class="truncate text-xs text-muted-foreground">
											as {ch.team_name}
										</p>{/if}
								</div>
								<span class={['display text-lg num', ch.standing === 1 && 'text-primary']}>
									P{ch.standing}
								</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<section aria-labelledby="favourites" class="rounded-lg border bg-card p-5">
				<h2 id="favourites" class="eyebrow">Favourites</h2>
				<p class="mt-1 text-xs text-muted-foreground">
					{number(data.layouts)} layouts · {number(data.cars)} cars raced
				</p>
				<h3 class="mt-4 text-sm font-bold">Tracks</h3>
				<ol class="mt-1 space-y-1 text-sm">
					{#each data.favouriteTracks as t (t.key)}
						{@const [track, config] = t.key.split('|')}
						<li class="flex justify-between gap-3">
							<a class="truncate hover:text-primary" href={trackHref(track, { config })}>
								{tracks.label(track, config)}
							</a>
							<span class="text-muted-foreground num">{t.count}</span>
						</li>
					{/each}
				</ol>
				<h3 class="mt-4 text-sm font-bold">Cars</h3>
				<ol class="mt-1 space-y-1 text-sm">
					{#each data.favouriteCars as t (t.key)}
						<li class="flex justify-between gap-3">
							<span class="truncate">{carNames.get(t.key)}</span>
							<span class="text-muted-foreground num">{t.count}</span>
						</li>
					{/each}
				</ol>
			</section>
		</aside>
	</div>
{/if}
