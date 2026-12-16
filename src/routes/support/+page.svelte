<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
	import ShieldIcon from '@lucide/svelte/icons/shield';
	import VideoIcon from '@lucide/svelte/icons/video';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import { driverHref } from '#lib/links.ts';
	import { site } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const instagram = site.socials.find((s) => s.label === 'Instagram')!.href;
	const youtube = site.socials.find((s) => s.label === 'YouTube')!.href;

	const ways = [
		{
			icon: FlagIcon,
			title: 'Race and bring a friend',
			text: 'Full grids are the point. Every new driver gets their own profile from the first lap.',
			href: site.discordInvite
		},
		{
			icon: VideoIcon,
			title: 'Stream or film a race',
			text: 'Send us your clips and onboards for YouTube and the highlights on the home page.',
			href: youtube
		},
		{
			icon: ShieldIcon,
			title: 'Help run events',
			text: 'Stewarding, organising a series or making a poster. Ask in Discord.',
			href: site.discordInvite
		},
		{
			icon: MegaphoneIcon,
			title: 'Share us',
			text: 'Follow and share on Instagram and Bluesky so more racers find the grid.',
			href: instagram
		}
	];

	const faq = [
		{
			q: 'Do I need to pay to race?',
			a: 'No. Every race, league and event is free. Supporting is optional.'
		},
		{
			q: 'What happens to the money?',
			a: 'It pays for the race servers, live timing and this website.'
		},
		{ q: 'Can I cancel any time?', a: 'Yes, Patreon memberships can be cancelled at any time.' }
	];

	// Highest tier first on the wall.
	const wall = $derived(
		[...site.tiers]
			.reverse()
			.map((t) => ({ tier: t, names: data.supporters.filter((s) => s.tier === t.id) }))
			.filter((g) => g.names.length)
	);
</script>

<svelte:head><title>Support us · Syndicate Motorsport</title></svelte:head>
<Seo
	title="Support us"
	description="Support Syndicate Motorsport on Patreon and keep the servers running."
/>

<header class="mb-14 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
	<div class="max-w-2xl">
		<p class="eyebrow text-primary">Support us</p>
		<h1 class="mt-3 display text-4xl sm:text-5xl">Keep the grid<br />running</h1>
		<p class="mt-4 text-lg text-muted-foreground">
			We run our events on dedicated servers and host this site for stats tracking. We don't pass
			that cost on to our drivers and never intend to. Everything here is paid for by supporters.
		</p>
	</div>
	{#if data.supporters.length}
		<a href="#supporters" class="rounded-lg border bg-card p-6 hover:border-primary">
			<span class="text-sm text-muted-foreground">Supported by</span>
			<span class="block display text-4xl text-primary num">{data.supporters.length} patrons</span>
			<span class="text-sm text-muted-foreground">Every name is listed below. Thank you.</span>
		</a>
	{/if}
</header>

<div class="space-y-16">
	<section aria-labelledby="tiers">
		<SectionTitle id="tiers" title="Become a supporter">
			<span class="text-sm text-muted-foreground">via Patreon · prices plus VAT</span>
		</SectionTitle>
		<ul class="grid gap-4 lg:grid-cols-3">
			{#each site.tiers as t (t.id)}
				<li
					class={['flex flex-col rounded-lg border bg-card p-6', t.recommended && 'border-primary']}
				>
					<p class="h-5 eyebrow text-[0.7rem] text-primary">{t.recommended ? 'Recommended' : ''}</p>
					<h3 class="mt-2 text-xl font-bold">{t.name}</h3>
					<p class="mt-1 display text-3xl num">
						{t.price}<span
							class="font-sans text-base font-normal text-muted-foreground normal-case"
						>
							/month
						</span>
					</p>
					<ul class="mt-5 flex-1 space-y-2">
						{#each t.perks as p (p)}
							<li class="flex gap-2 text-sm">
								<CheckIcon class="mt-0.5 size-4 shrink-0 text-primary" />{p}
							</li>
						{/each}
					</ul>
					<a
						data-umami-event="support-tier"
						data-umami-event-tier={t.name}
						href={site.patreon}
						rel="external noopener"
						class={[
							'mt-6 inline-flex min-h-11 items-center justify-center rounded-md px-5 font-bold',
							t.recommended
								? 'bg-primary text-primary-foreground hover:bg-primary/90'
								: 'border border-input hover:border-primary'
						]}
					>
						Join as {t.name}
					</a>
				</li>
			{/each}
		</ul>
	</section>

	<section aria-labelledby="ways">
		<SectionTitle id="ways" title="Other ways to help" />
		<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			{#each ways as w (w.title)}
				{@const Icon = w.icon}
				<li>
					<a
						data-umami-event="support-way"
						data-umami-event-way={w.title}
						href={w.href}
						rel="external noopener"
						class="block h-full rounded-lg border bg-card p-5 hover:border-primary"
					>
						<Icon class="size-5 text-primary" aria-hidden="true" />
						<span class="mt-3 block font-bold">{w.title}</span>
						<span class="mt-1 block text-sm text-muted-foreground">{w.text}</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>

	{#if wall.length}
		<section aria-labelledby="supporters">
			<SectionTitle id="supporters" title="Our supporters" />
			<div class="space-y-6">
				{#each wall as g (g.tier.id)}
					<div>
						<p class="mb-2 text-sm font-bold text-muted-foreground">{g.tier.name}</p>
						<ul class="flex flex-wrap gap-2">
							{#each g.names as s (s.display_name)}
								<li class="rounded-md border bg-card px-3 py-1.5 font-semibold">
									{#if s.steam_guid}<a class="hover:text-primary" href={driverHref(s.steam_guid)}>
											{s.display_name}
										</a>{:else}{s.display_name}{/if}
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<section aria-labelledby="faq">
		<SectionTitle id="faq" title="Questions" />
		<dl class="grid gap-6 md:grid-cols-3">
			{#each faq as f (f.q)}
				<div>
					<dt class="font-bold">{f.q}</dt>
					<dd class="mt-1 text-muted-foreground">{f.a}</dd>
				</div>
			{/each}
		</dl>
	</section>
</div>
