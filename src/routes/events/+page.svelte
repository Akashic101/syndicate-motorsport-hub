<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { trackSearch } from '#lib/analytics.ts';
	import SearchIcon from '@lucide/svelte/icons/search';
	import LocalTime from '#lib/components/LocalTime.svelte';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import { shortTime, weekdayName, zoneLabel } from '#lib/calendar.ts';
	import { day } from '#lib/format.ts';
	import { championshipHref, resultsHref } from '#lib/links.ts';
	import { fold } from '#lib/names.ts';
	import { site } from '#lib/site.ts';
	import { getTrackNames } from '#lib/tracks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const trackNames = getTrackNames();
	const tracks = $derived(trackNames());

	// Events without a weekly series are one-offs: specials.
	const weekly = $derived(data.upcoming.filter((e) => e.series_slug));
	const specials = $derived(data.upcoming.filter((e) => !e.series_slug));

	let archiveQuery = $state('');
	const archiveByYear = $derived.by(() => {
		const needle = fold(archiveQuery.trim());
		const groups: [string, typeof data.archive][] = [];
		for (const c of data.archive) {
			if (needle && !fold(`${c.name} ${c.description ?? ''}`).includes(needle)) continue;
			const year = c.start_date?.slice(0, 4) ?? 'Undated';
			const group = groups.find((g) => g[0] === year);
			if (group) group[1].push(c);
			else groups.push([year, [c]]);
		}
		return groups;
	});

	const STATUS = {
		upcoming: 'Coming up',
		signup: 'Sign-ups open',
		running: 'Running',
		finished: 'Finished'
	} as const;
</script>

<svelte:head><title>Events &amp; leagues · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Events & leagues"
	description="Championships, leagues and open race nights at Syndicate Motorsport."
/>

<header class="mb-14 max-w-3xl">
	<p class="eyebrow text-primary">Events &amp; leagues</p>
	<h1 class="mt-3 display text-4xl sm:text-5xl">Find your grid</h1>
	<p class="mt-4 text-lg text-muted-foreground">
		Weekly nights are open: no sign-up, just join the server in Content Manager and the voice chat
		in Discord if you want to chat with the community. Championships and specials use sign-ups on <a
			data-umami-event="join-discord"
			data-umami-event-place="events-intro"
			class="link"
			href={site.discordInvite}
			rel="external noopener"
		>
			Discord
		</a>.
	</p>
	<p class="mt-4 text-muted-foreground">
		Everyone races by the same rules, on open nights and in championships:
		<a
			class="font-semibold link"
			href={site.rulebook}
			rel="external noopener"
			data-umami-event="rulebook"
			data-umami-event-place="events-intro"
		>
			read the rulebook
		</a>.
	</p>
</header>

<div class="space-y-16">
	<section aria-labelledby="next">
		<SectionTitle id="next" title="Next races">
			<span class="text-sm text-muted-foreground">Times in your time zone</span>
		</SectionTitle>
		{#if weekly.length}
			<ul class="divide-y rounded-lg border bg-card">
				{#each weekly as e (e.id)}
					<li class="flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-4">
						<span class="w-40 shrink-0 font-bold text-primary num">
							<LocalTime iso={e.starts_at} />
						</span>
						<span class="min-w-0 flex-1">
							<span class="font-semibold">{e.series_name}</span>
							<span class="text-muted-foreground"> · {e.title}</span>
							{#if e.track_name}<span class="text-muted-foreground">
									· {tracks.label(e.track_name, e.track_config)}
								</span>{/if}
						</span>
						{#if e.url}<a
								data-umami-event="calendar-event-link"
								data-umami-event-series={e.series_name}
								class="text-sm font-semibold text-primary hover:underline"
								href={e.url}
								rel="external noopener"
							>
								On Discord →
							</a>{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-muted-foreground">
				No races on the calendar right now. New ones are announced in
				<a
					data-umami-event="join-discord"
					data-umami-event-place="events-calendar"
					class="link"
					href={site.discordInvite}
					rel="external noopener"
				>
					our Discord
				</a>.
			</p>
		{/if}
	</section>

	{#if data.series.length}
		<section aria-labelledby="weekly">
			<SectionTitle id="weekly" title="Every week">
				<span class="text-sm text-muted-foreground">{data.series.length} race nights</span>
			</SectionTitle>
			<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{#each data.series as s (s.id)}
					<li class="flex flex-col rounded-lg border bg-card p-5">
						<p class="eyebrow text-primary">
							{s.weekday ? weekdayName(s.weekday) : 'Weekly'}{#if s.start_time}
								· {shortTime(s.start_time)} {zoneLabel(s.time_zone)}{/if}
						</p>
						<h3 class="mt-2 text-xl font-bold">{s.name}</h3>
						{#if s.description}<p class="mt-1 flex-1 text-sm text-muted-foreground">
								{s.description}
							</p>{/if}
						{#if s.server}<p class="mt-4 text-sm">
								<span class="text-muted-foreground">Server</span>
								{s.server.name}
							</p>{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section aria-labelledby="championship">
		<SectionTitle id="championship" title="Championships" />
		{#if data.current.length}
			<ul class="grid gap-4 lg:grid-cols-2">
				{#each data.current as c (c.id)}
					<li class="flex flex-col rounded-lg border bg-card p-6">
						<p class="eyebrow text-primary">
							{STATUS[c.status as keyof typeof STATUS] ?? c.status}
						</p>
						<h3 class="mt-2 display text-2xl">
							<a class="hover:text-primary" href={championshipHref(c.slug)}>{c.name}</a>
						</h3>
						<p class="mt-1 text-sm text-muted-foreground">
							Season {c.season}{#if c.round_count}
								· {c.round_count} rounds{/if}{#if c.start_date}
								· {day(c.start_date)}{#if c.end_date}
									– {day(c.end_date)}{/if}{/if}
						</p>
						{#if c.description}<p class="mt-3 flex-1 text-muted-foreground">{c.description}</p>{/if}
						<div class="mt-5 flex flex-wrap gap-3">
							<a
								href={championshipHref(c.slug)}
								class="inline-flex min-h-11 items-center rounded-md border border-input px-5 font-bold hover:border-primary"
							>
								Standings
							</a>
							{#if c.sign_up_url && c.status !== 'running'}
								<a
									data-umami-event="championship-sign-up"
									data-umami-event-championship={c.slug}
									data-umami-event-place="events"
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
									data-umami-event-place="events"
									href={c.info_url}
									rel="external noopener"
									class="inline-flex min-h-11 items-center px-2 font-semibold text-primary hover:underline"
								>
									Rules &amp; info →
								</a>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="rounded-lg border bg-card p-6">
				<p class="text-muted-foreground">
					No championship running right now. The next one is announced on Discord; supporters get
					early registration.
				</p>
				<a
					data-umami-event="join-discord"
					data-umami-event-place="events-championships"
					href={site.discordInvite}
					rel="external noopener"
					class="mt-4 inline-flex min-h-11 items-center rounded-md border border-input px-5 font-bold hover:border-primary"
				>
					Get notified on Discord
				</a>
			</div>
		{/if}
	</section>

	{#if specials.length}
		<section aria-labelledby="specials">
			<SectionTitle id="specials" title="Special events" />
			<ul class="grid gap-4 lg:grid-cols-2">
				{#each specials as e (e.id)}
					<li class="rounded-lg border bg-card p-6">
						<p class="eyebrow text-primary"><LocalTime iso={e.starts_at} /></p>
						<h3 class="mt-2 display text-2xl">{e.title}</h3>
						{#if e.description}<p
								class="mt-3 line-clamp-4 whitespace-pre-line text-muted-foreground"
							>
								{e.description}
							</p>{/if}
						{#if e.url}<a
								data-umami-event="calendar-event-link"
								data-umami-event-series="special"
								href={e.url}
								rel="external noopener"
								class="mt-4 inline-flex font-semibold text-primary hover:underline"
							>
								Details and sign-up on Discord →
							</a>{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.archive.length}
		<section aria-labelledby="archive">
			<SectionTitle id="archive" title="Championship archive" />
			<div class="relative mb-6 max-w-md">
				<label for="archive-search" class="sr-only">Search the archive</label>
				<SearchIcon
					class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<input
					id="archive-search"
					type="search"
					bind:value={archiveQuery}
					oninput={() =>
						trackSearch('championship-archive', () =>
							archiveByYear.reduce((n, [, list]) => n + list.length, 0)
						)}
					placeholder="Search {data.archive.length} championships"
					class="h-11 w-full rounded-md border border-input bg-card pr-3 pl-9 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
				/>
			</div>
			<div class="space-y-8">
				{#each archiveByYear as [year, items] (year)}
					<div class="grid gap-4 sm:grid-cols-[100px_1fr]">
						<p class="display text-2xl text-muted-foreground num">{year}</p>
						<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							{#each items as c (c.id)}
								<li>
									<a
										href={championshipHref(c.slug)}
										class="block h-full rounded-lg border bg-card p-4 hover:border-primary"
									>
										<strong>{c.name}</strong>{#if c.season > 1}<span class="text-muted-foreground">
												· season {c.season}
											</span>{/if}
										{#if c.description}<span class="mt-1 block text-sm text-muted-foreground">
												{c.description}
											</span>{/if}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{:else}
					<p class="text-muted-foreground">No championship matches “{archiveQuery}”.</p>
				{/each}
			</div>
		</section>
	{/if}

	<section aria-labelledby="servers">
		<SectionTitle id="servers" title="Our servers" />
		<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.servers as s (s.slug)}
				<li class="rounded-lg border bg-card p-5">
					<p class="font-bold">{s.name}</p>
					{#if s.remote_title && s.remote_title !== s.name}<p class="text-sm text-muted-foreground">
							{s.remote_title}
						</p>{/if}
					<div class="mt-3 flex gap-4 text-sm font-semibold">
						<a
							data-umami-event="live-timing"
							data-umami-event-server={s.slug}
							class="text-primary hover:underline"
							href="{s.base_url}/live-timing"
							rel="external noopener"
						>
							Live timing
						</a>
						<a class="hover:text-primary" href={resultsHref({ server: s.slug })}>Results</a>
					</div>
				</li>
			{/each}
		</ul>
	</section>
</div>
