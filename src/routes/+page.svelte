<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import Flag from '#lib/components/Flag.svelte';
	import LiveServers from '#lib/components/LiveServers.svelte';
	import LocalTime from '#lib/components/LocalTime.svelte';
	import YourCorner from '#lib/components/YourCorner.svelte';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import { getCarNames } from '#lib/cars.ts';
	import { day, lapTime, number } from '#lib/format.ts';
	import {
		championshipHref,
		driverHref,
		eventsHref,
		carHref,
		resultsHref,
		sessionHref,
		supportHref,
		trackGameMapHref,
		trackHref,
		trackOfTheDayHref,
		wrappedHref
	} from '#lib/links.ts';
	import { site } from '#lib/site.ts';
	import { WRAPPED_YEAR, wrappedBannerOn } from '#lib/wrapped.ts';
	import { weekdayName } from '#lib/calendar.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());
	const s = $derived(data.stats);
	const getCars = getCarNames();
	const carNames = $derived(getCars());
	const carName = (model: string | null) => (model && carNames.get(model)) || model || '';

	/** "+0.561 s" */
	const gapLabel = (ms: number) => `${(ms / 1000).toFixed(3)} s`;
	const names = (list: { name: string }[], max = 3) =>
		list
			.slice(0, max)
			.map((d) => d.name)
			.join(', ') + (list.length > max ? ` and ${list.length - max} more` : '');

	// Respect "reduce motion": show the poster frame instead of the looping video.
	let reduceMotion = $state(false);
	$effect(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		reduceMotion = mq.matches;
		const onChange = () => (reduceMotion = mq.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

	const years = $derived(
		s?.first_date
			? Math.floor((Date.now() - new Date(s.first_date).getTime()) / (365.25 * 24 * 3600 * 1000))
			: null
	);

	const tiles = $derived(
		[
			{ icon: GlobeIcon, v: number(s?.drivers), l: `drivers from ${s?.nations ?? '–'} nations` },
			s?.races != null && { icon: TrophyIcon, v: number(s.races), l: 'races logged' },
			s?.laps != null && { icon: TimerIcon, v: number(s.laps), l: 'laps driven' },
			years != null && { icon: FlagIcon, v: `${years}+`, l: `years racing, since ${site.since}` }
		].filter((t) => !!t)
	);

	// Busiest weekday, for the "since" list.
	const topWeekday = $derived.by(() => {
		const byDay = (s?.races_by_weekday ?? {}) as Record<string, number>;
		const best = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
		return best ? { day: weekdayName(Number(best[0])), races: best[1] } : null;
	});

	// Races and laps are already in the tiles above, so this list shows other numbers.
	const since = $derived(
		[
			s?.sessions != null && { v: number(s.sessions), l: 'sessions' },
			s?.tracks != null && { v: number(s.tracks), l: 'different tracks driven' },
			s?.cars != null && { v: number(s.cars), l: 'different cars raced' },
			s?.km != null && {
				v: s.km >= 1e6 ? `${(s.km / 1e6).toFixed(2)}M km` : `${number(s.km)} km`,
				l: `driven, ${Math.floor(s.km / 40_075)}× round the Earth`
			},
			s?.lap_records != null && { v: number(s.lap_records), l: 'track and car combinations raced' },
			topWeekday && { v: number(topWeekday.races), l: `races on a ${topWeekday.day} night` }
		].filter((x) => !!x)
	);

	const joinSteps = [
		{
			title: 'Join our Discord',
			text: 'Race announcements, sign-ups, server info and the people you race with.'
		},
		{
			title: 'Get Assetto Corsa and Content Manager',
			text: 'Content Manager shows our servers and downloads any car or track you are missing when you join.'
		},
		{
			title: 'Pick a race and join the server',
			text: 'Weekly nights need no sign-up: find the server in Content Manager and join. Championships open sign-ups on Discord.'
		}
	];

	const leagues = $derived([
		...data.series.map((x) => ({
			href: eventsHref(),
			when: x.weekday ? `${weekdayName(x.weekday)}s` : 'Weekly',
			name: x.name,
			desc: x.description ?? ''
		})),
		...data.championships.map((c) => ({
			href: championshipHref(c.slug),
			when: c.status === 'signup' ? 'Sign-ups open' : 'Now running',
			name: c.season > 1 ? `${c.name} · season ${c.season}` : c.name,
			desc: c.description ?? ''
		}))
	]);
</script>

<svelte:head>
	<title>{site.name} · Sim racing community</title>
	<link rel="preload" href="/videos/intro-poster.webp" as="image" />
</svelte:head>
<Seo
	title={site.name}
	description="Syndicate Motorsport is an Assetto Corsa sim racing community: weekly races, championships and results for {s?.drivers} drivers from {s?.nations} nations."
/>

<section class="relative isolate flex min-h-[640px] flex-col overflow-hidden lg:min-h-[720px]">
	{#if reduceMotion}
		<img
			src="/videos/intro-poster.webp"
			alt=""
			class="absolute inset-0 -z-20 size-full object-cover"
		/>
	{:else}
		<video
			class="absolute inset-0 -z-20 size-full object-cover"
			src="/videos/intro.mp4"
			poster="/videos/intro-poster.webp"
			autoplay
			muted
			loop
			playsinline
			preload="auto"
			aria-hidden="true"
		></video>
	{/if}
	<!-- Keep the text readable over any frame. -->
	<div
		aria-hidden="true"
		class="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#0a0e13_0%,rgb(10_14_19/0.9)_34%,rgb(10_14_19/0.35)_70%,rgb(10_14_19/0.2)_100%),linear-gradient(0deg,#0a0e13_0%,rgb(10_14_19/0)_30%)]"
	></div>

	<div class="mx-auto w-full max-w-7xl flex-1 px-4 pt-40 pb-20 sm:px-8 lg:pt-48">
		<div class="flex items-center gap-5">
			<span aria-hidden="true" class="h-px w-28 bg-[#4a5866]"></span>
		</div>
		<h1 class="mt-5 display text-[clamp(1.75rem,8.6vw,5.5rem)]">
			Syndicate<br /><span class="text-primary">Motorsport</span>
		</h1>
		<p class="mt-6 max-w-xl text-lg text-[#d3dae1] sm:text-xl">
			From historic cars to modern day racing: a community of {number(s?.drivers)} sim racers from
			{s?.nations} nations, racing every week.
		</p>
		<div class="mt-8 flex flex-wrap gap-3">
			<a
				href={eventsHref()}
				class="inline-flex min-h-12 items-center gap-2.5 rounded-md bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90"
			>
				Events &amp; leagues <ArrowRightIcon class="size-4" />
			</a>
			<a
				data-umami-event="join-discord"
				data-umami-event-place="home-hero"
				href={site.discordInvite}
				rel="external noopener"
				class="inline-flex min-h-12 items-center rounded-md border-[1.5px] border-foreground px-6 font-bold hover:bg-foreground hover:text-background"
			>
				Join the Grid
			</a>
		</div>
	</div>
</section>

{#if wrappedBannerOn()}
	<aside aria-label="Wrapped {WRAPPED_YEAR}" class="border-t bg-primary text-primary-foreground">
		<a
			href={wrappedHref()}
			class="group mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 sm:px-8"
		>
			<span class="display text-xl">Wrapped {WRAPPED_YEAR} is here</span>
			<span class="font-semibold">Your year in our community as a recap just for you.</span>
			<ArrowRightIcon class="ml-auto size-5 transition-transform group-hover:translate-x-1" />
		</a>
	</aside>
{/if}

<!-- Community numbers and the next races -->
<section aria-label="Community and next races" class="border-y bg-card">
	<div class="mx-auto grid max-w-7xl gap-px px-4 sm:px-8 lg:grid-cols-[1fr_minmax(0,420px)]">
		<ul class="grid grid-cols-2 gap-6 py-8 sm:grid-cols-4 lg:pr-8">
			{#each tiles as t (t.l)}
				{@const Icon = t.icon}
				<li class="flex items-start gap-3">
					<Icon class="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
					<div>
						<p class="display text-2xl num">{t.v}</p>
						<p class="text-sm text-muted-foreground">{t.l}</p>
					</div>
				</li>
			{/each}
		</ul>
		<div class="border-t py-6 lg:border-t-0 lg:border-l lg:pl-8">
			<div class="mb-3 flex items-center justify-between gap-4">
				<p class="eyebrow text-primary">Upcoming races</p>
				<a href={eventsHref()} class="text-sm font-semibold hover:text-primary">Calendar →</a>
			</div>
			{#if data.upcoming.length}
				<ul class="space-y-3">
					{#each data.upcoming.slice(0, 3) as e (e.id)}
						<li class="flex gap-4">
							<p class="w-28 shrink-0 text-sm font-bold text-primary num">
								<LocalTime iso={e.starts_at} />
							</p>
							<div class="min-w-0">
								<p class="truncate font-semibold">
									{#if e.url}<a
											data-umami-event="calendar-event-link"
											data-umami-event-place="home"
											href={e.url}
											rel="external noopener"
											class="hover:text-primary"
										>
											{e.series_name ?? e.title}
										</a>{:else}{e.series_name ?? e.title}{/if}
								</p>
								<p class="truncate text-sm text-muted-foreground">
									{e.series_name ? e.title : ''}{#if e.track_name}{e.series_name
											? ' · '
											: ''}{tracks.label(e.track_name, e.track_config)}{/if}
								</p>
							</div>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-sm text-muted-foreground">
					The next races are announced in
					<a
						data-umami-event="join-discord"
						data-umami-event-place="home-calendar"
						class="link"
						href={site.discordInvite}
						rel="external noopener"
					>
						our Discord
					</a>.
				</p>
			{/if}
		</div>
	</div>
</section>

<div class="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-8">
	{#if data.puzzle}
		<section aria-labelledby="track-of-the-day">
			<a
				href={trackOfTheDayHref()}
				data-umami-event="track-game-open"
				data-umami-event-place="home"
				class="group grid items-center gap-6 rounded-lg border bg-card p-6 hover:border-primary sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-10 sm:p-8"
			>
				<img
					src={trackGameMapHref(data.puzzle.round)}
					alt="Outline of today's circuit"
					class="h-44 w-full object-contain sm:h-52"
				/>
				<div>
					<p class="eyebrow text-primary">Track of the Day #{data.puzzle.number}</p>
					<h2 id="track-of-the-day" class="mt-3 display text-3xl sm:text-4xl">
						Do you know this circuit?
					</h2>
					<p class="mt-3 max-w-md text-muted-foreground">
						Guess it in six tries, earn XP and climb the leaderboard. There's a new track every day.
					</p>
					<span
						class="mt-5 inline-flex min-h-12 items-center gap-2.5 rounded-md bg-primary px-6 font-bold text-primary-foreground group-hover:bg-primary/90"
					>
						Play today's track <ArrowRightIcon class="size-4" />
					</span>
				</div>
			</a>
		</section>
	{/if}
	<YourCorner />
	<LiveServers />

	{#if leagues.length}
		<section aria-labelledby="race-with-us">
			<SectionTitle
				id="race-with-us"
				title="Race with us"
				link={{ href: eventsHref(), label: 'All events' }}
			/>
			<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{#each leagues as l (l.name)}
					<li>
						<a
							href={l.href}
							class="group flex h-full flex-col rounded-lg border bg-card p-5 hover:border-primary"
						>
							<span class="eyebrow text-primary">{l.when}</span>
							<span class="mt-2 text-lg font-bold group-hover:text-primary">{l.name}</span>
							{#if l.desc}<span class="mt-1 text-sm text-muted-foreground">{l.desc}</span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div class={['grid gap-14', since.length && 'lg:grid-cols-[minmax(0,1fr)_360px]']}>
		<section aria-labelledby="latest-results" class="min-w-0">
			<SectionTitle
				id="latest-results"
				title="Latest results"
				link={{ href: resultsHref(), label: 'All results' }}
			/>
			<div class="overflow-x-auto rounded-lg border bg-card">
				<table class="w-full text-sm">
					<thead>
						<tr class="text-left text-xs tracking-widest text-muted-foreground uppercase">
							<th class="px-4 py-3 font-bold">Date</th>
							<th class="px-4 py-3 font-bold">Event</th>
							<th class="px-4 py-3 font-bold">Track</th>
							<th class="px-4 py-3 text-right font-bold">Field</th>
							<th class="px-4 py-3 font-bold">Winner</th>
						</tr>
					</thead>
					<tbody>
						{#each data.races as r (r.id)}
							<tr class="border-t">
								<td class="px-4 py-3 whitespace-nowrap text-muted-foreground num">{day(r.date)}</td>
								<td class="px-4 py-3">
									<a
										class="font-semibold hover:text-primary"
										href={sessionHref(r.server.slug, r.file_name)}
									>
										{r.event_name || 'Race'}
									</a>
								</td>
								<td class="px-4 py-3">{tracks.label(r.track_name, r.track_config)}</td>
								<td class="px-4 py-3 text-right num">{r.driver_count}</td>
								<td class="px-4 py-3">
									{#if r.leader_guid}<a class="hover:text-primary" href={driverHref(r.leader_guid)}>
											{r.leader_name}
										</a>{:else}–{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>

		{#if since.length}
			<section aria-labelledby="since">
				<SectionTitle id="since" title="Since {site.since}" />
				<dl class="grid grid-cols-2 gap-x-6 gap-y-5">
					{#each since as x (x.l)}
						<div class="flex flex-col-reverse">
							<dt class="text-sm text-muted-foreground">{x.l}</dt>
							<dd class="display text-xl num">{x.v}</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/if}
	</div>

	{#if data.records.length || data.unlocks.length || data.newFaces.total}
		<div class="grid gap-14 lg:grid-cols-3">
			{#if data.records.length}
				<section aria-labelledby="records">
					<SectionTitle id="records" title="Fresh lap records" />
					<ul class="divide-y rounded-lg border bg-card">
						{#each data.records as r (r.track_name + r.track_config + r.car_model)}
							<li class="px-4 py-3">
								<p class="flex items-baseline justify-between gap-3">
									<a
										class="truncate font-semibold hover:text-primary"
										href={trackHref(r.track_name, { layout: r.track_config || null })}
									>
										{tracks.label(r.track_name, r.track_config)}
									</a>
									<a
										class="shrink-0 font-bold text-primary num hover:underline"
										href={sessionHref(r.server_slug, r.file_name)}
									>
										{lapTime(r.lap_time_ms)}
									</a>
								</p>
								<p class="truncate text-sm text-muted-foreground">
									{#if r.driver_guid}<a
											class="text-foreground hover:text-primary"
											href={driverHref(r.driver_guid)}
										>
											{r.driver_name}
										</a>{:else}{r.driver_name}{/if}
									·
									<a class="hover:text-primary" href={carHref(r.car_model ?? '')}>
										{carName(r.car_model)}
									</a>
								</p>
								<p class="text-xs text-muted-foreground">
									{[
										day(r.date),
										r.runner_up_ms &&
											`${gapLabel(r.runner_up_ms - r.lap_time_ms)} ahead of ${r.runner_up_name}`,
										`${r.drivers} drivers`
									]
										.filter(Boolean)
										.join(' · ')}
								</p>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if data.unlocks.length}
				<section aria-labelledby="unlocks">
					<SectionTitle id="unlocks" title="Recent achievements" />
					<ul class="divide-y rounded-lg border bg-card">
						{#each data.unlocks as u (u.key)}
							<li class="flex gap-3 px-4 py-3">
								{#if u.icon}
									<img
										src={u.icon}
										alt=""
										width="40"
										height="40"
										class="size-10 shrink-0 rounded"
									/>
								{:else}
									<span class="size-10 shrink-0 rounded bg-secondary" aria-hidden="true"></span>
								{/if}
								<div class="min-w-0">
									<p class="font-semibold">{u.name}</p>
									<p class="text-sm text-muted-foreground">
										{#if u.drivers.length === 1}
											<a
												class="text-foreground hover:text-primary"
												href={driverHref(u.drivers[0].guid)}
											>
												{u.drivers[0].name}
											</a>
										{:else}
											{names(u.drivers)}
										{/if}
										· {day(u.at)}
									</p>
								</div>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if data.newFaces.total}
				<section aria-labelledby="new-faces">
					<SectionTitle id="new-faces" title="New faces" />
					<div class="rounded-lg border bg-card p-5">
						<p>
							Welcome to the <strong class="num">{data.newFaces.total}</strong>
							{data.newFaces.total === 1 ? 'driver' : 'drivers'} who raced with us for the first time
							this month!
						</p>
						<ul class="mt-4 flex flex-wrap gap-2">
							{#each data.newFaces.drivers as d (d.guid)}
								<li>
									<a
										href={driverHref(d.guid)}
										class="inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold hover:border-primary"
									>
										<Flag code={d.nation} class="h-3 w-4 rounded-[2px]" />{d.name}
									</a>
								</li>
							{/each}
						</ul>
						{#if data.newFaces.total > data.newFaces.drivers.length}
							<p class="mt-3 text-sm text-muted-foreground">
								…and {data.newFaces.total - data.newFaces.drivers.length} more.
							</p>
						{/if}
					</div>
				</section>
			{/if}
		</div>
	{/if}

	<section
		aria-labelledby="join"
		class="grid gap-10 rounded-lg border border-primary/40 bg-card p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
	>
		<div>
			<p class="eyebrow text-primary">Join the grid</p>
			<h2 id="join" class="mt-3 display text-3xl sm:text-4xl">Race with us this week</h2>
			{#if data.discord}
				<p class="mt-4 flex flex-wrap gap-x-6 gap-y-2">
					<span>
						<strong class="display text-2xl num">{number(data.discord.members)}</strong>
						<span class="text-muted-foreground">members on Discord</span>
					</span>
					<span class="flex items-center gap-2">
						<span class="size-2.5 rounded-full bg-primary" aria-hidden="true"></span><strong
							class="display text-2xl num"
						>
							{number(data.discord.online)}
						</strong>
						<span class="text-muted-foreground">online now</span>
					</span>
				</p>
			{/if}
			<a
				data-umami-event="join-discord"
				data-umami-event-place="home-community"
				href={site.discordInvite}
				rel="external noopener"
				class="mt-6 inline-flex min-h-12 items-center gap-2.5 rounded-md bg-[#5865F2] px-6 font-bold text-white hover:bg-[#4752c4]"
			>
				Join our Discord <ArrowRightIcon class="size-4" />
			</a>
		</div>
		<ol class="grid gap-4">
			{#each joinSteps as step, i (step.title)}
				<li class="flex gap-4">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground"
					>
						{i + 1}
					</span>
					<div>
						<p class="font-bold">{step.title}</p>
						<p class="text-sm text-muted-foreground">{step.text}</p>
					</div>
				</li>
			{/each}
		</ol>
	</section>

	<section
		aria-labelledby="support"
		class="grid gap-10 rounded-lg border bg-card p-6 sm:p-10 lg:grid-cols-2"
	>
		<div>
			<p class="eyebrow text-primary">Support us</p>
			<h2 id="support" class="mt-3 display text-3xl sm:text-4xl">
				Free to race.<br />Kept running by you.
			</h2>
			<p class="mt-4 max-w-md text-muted-foreground">
				We run dedicated servers and this site for stats tracking. We don't pass that cost on to
				drivers and never intend to. Supporters on Patreon cover it.
			</p>
		</div>
		<ul class="grid gap-3">
			{#each site.tiers as t (t.id)}
				<li>
					<a
						href={supportHref()}
						class={[
							'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg border p-4 hover:border-primary',
							t.recommended && 'border-primary'
						]}
					>
						<span class="font-bold">
							{t.name}
							{#if t.recommended}<span class="ml-2 eyebrow text-[0.65rem] text-primary">
									Recommended
								</span>{/if}
						</span>
						<span class="font-bold num">
							{t.price}<span class="text-sm font-normal text-muted-foreground"> /month</span>
						</span>
						<span class="w-full text-sm text-muted-foreground">
							{t.perks.filter((p) => !p.startsWith('Everything')).join(' · ')}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
</div>
