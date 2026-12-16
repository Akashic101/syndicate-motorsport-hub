<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import ServerIcon from '@lucide/svelte/icons/server';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { site } from '#lib/site.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { dateTime, number } from '#lib/format.ts';
	import { resultsHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Servers · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Servers"
	description="The Syndicate Motorsport Assetto Corsa servers and what they run."
/>

<PageHeader title="Servers" description="Result pages that are imported every hour." />

<aside
	aria-labelledby="rent"
	class="mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-primary/40 bg-card p-5"
>
	<ServerIcon class="size-6 shrink-0 text-primary" aria-hidden="true" />
	<div class="min-w-0 flex-1">
		<h2 id="rent" class="font-bold">Need a server of your own?</h2>
		<p class="text-sm text-muted-foreground">
			Want to rent a server for Assetto Corsa or Le Mans Ultimate? Reach out to
			<strong class="text-foreground">PirateLaserBeam</strong> on Discord.
		</p>
	</div>
	<a
		data-umami-event="join-discord"
		data-umami-event-place="servers"
		href={site.discordInvite}
		rel="external noopener"
		class="inline-flex min-h-10 items-center rounded-md border px-4 text-sm font-bold hover:bg-secondary"
	>
		Open Discord
	</a>
</aside>

<div class="grid gap-4 md:grid-cols-2">
	{#each data.servers as s (s.slug)}
		<Card.Root>
			<Card.Header>
				<Card.Title>{s.name}</Card.Title>
				{#if s.remote_title && s.remote_title !== s.name}<Card.Description>
						{s.remote_title}
					</Card.Description>{/if}
				<Card.Action>
					<Button
						data-umami-event="server-website"
						data-umami-event-server={s.slug}
						variant="ghost"
						size="sm"
						href="{s.base_url}/results"
						target="_blank"
						rel="external noopener"
					>
						Server<ExternalLinkIcon />
					</Button>
				</Card.Action>
			</Card.Header>
			<Card.Content>
				<dl class="grid grid-cols-3 gap-2">
					<div>
						<dt class="text-xs text-muted-foreground">Sessions</dt>
						<dd class="text-lg font-semibold num">{number(s.sessions)}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Latest session</dt>
						<dd class="num">{dateTime(s.latest)}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Last checked</dt>
						<dd class="num">{dateTime(s.last_scraped_at)}</dd>
					</div>
				</dl>
				{#if s.last_scrape_error}
					<p
						class="mt-3 flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
					>
						<TriangleAlertIcon class="size-4 shrink-0" />Last import had problems: {s.last_scrape_error}
					</p>
				{/if}
			</Card.Content>
			<Card.Footer class="border-t pt-3 pb-3">
				<Button
					data-umami-event="server-sessions"
					data-umami-event-server={s.slug}
					variant="ghost"
					size="sm"
					href={resultsHref({ server: s.slug })}
					class="-ml-2"
				>
					Browse sessions<ArrowRightIcon />
				</Button>
			</Card.Footer>
		</Card.Root>
	{/each}
</div>
