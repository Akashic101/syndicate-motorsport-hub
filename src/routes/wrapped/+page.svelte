<script lang="ts">
	import { track } from '#lib/analytics.ts';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import LinkIcon from '@lucide/svelte/icons/link';
	import WrappedStory from '#lib/components/WrappedStory.svelte';
	import { settingsHref, driverHref, driverWrappedHref, wrappedHref } from '#lib/links.ts';
	import { site } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** How far the member got through their own cards, for the admin overview. */
	function reportProgress(card: number) {
		void fetch(resolve('/wrapped/progress'), {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ card }),
			keepalive: true
		}).catch(() => undefined);
	}

	let saving = $state(false);
	let copied = $state(false);

	const shareUrl = $derived(
		data.state === 'ready' || data.state === 'none'
			? new URL(driverWrappedHref(data.guid), page.url.origin).href
			: ''
	);

	async function copyLink() {
		await navigator.clipboard.writeText(shareUrl);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 font-bold';
</script>

<svelte:head>
	<title>Wrapped {data.year} · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto max-w-3xl">
	<p class="eyebrow text-primary">Syndicate Wrapped</p>
	<h1 class="mt-3 display text-4xl sm:text-6xl">Your {data.year}</h1>

	{#if data.state === 'signed-out'}
		<p class="mt-4 text-lg text-muted-foreground">
			Your year on our servers: races, rivals, favourite tracks and more, as a set of cards. Sign in
			with Discord to see yours. Only you can see it unless you share it.
		</p>
		<form method="POST" action={resolve('/auth/discord')} class="mt-8">
			<input type="hidden" name="next" value={wrappedHref()} />
			<button
				class={[button, 'bg-[#5865F2] text-white hover:bg-[#4752c4]']}
				data-umami-event="sign-in"
				data-umami-event-place="wrapped"
			>
				Sign in with Discord
			</button>
		</form>
	{:else if data.state === 'no-steam'}
		<p class="mt-4 text-lg text-muted-foreground">
			Your Wrapped is made from your results, which are saved under your Steam account. Link Steam
			once, and your cards show up here.
		</p>
		<a
			href={settingsHref()}
			class={[button, 'mt-8 bg-primary text-primary-foreground hover:bg-primary/90']}
		>
			Link Steam
		</a>
	{:else if data.state === 'none'}
		<p class="mt-4 text-lg text-muted-foreground">
			There's no Wrapped {data.year} for you. It's made for everyone who raced on our servers this year;
			if you did and it's missing, tell us on
			<a
				class="link"
				href={site.discordInvite}
				rel="external noopener"
				data-umami-event="join-discord"
				data-umami-event-place="wrapped"
			>
				Discord
			</a>.
		</p>
		<a
			href={driverHref(data.guid)}
			class={[button, 'mt-8 border border-input hover:border-primary']}
		>
			Go to your profile
		</a>
	{:else}
		<p class="mt-4 text-lg text-muted-foreground">
			Swipe through your year on our servers. Only you can see these cards unless you share them.
		</p>

		<div class="mt-10">
			<WrappedStory
				cards={data.cards}
				title="Your Wrapped {data.year}"
				onprogress={reportProgress}
			/>
		</div>

		<section aria-labelledby="share" class="mt-14 rounded-lg border bg-card p-6">
			<h2 id="share" class="eyebrow">Share</h2>
			<form
				method="POST"
				action="?/share"
				class="mt-4"
				use:enhance={() => {
					saving = true;
					return async ({ update }) => {
						await update({ reset: false });
						saving = false;
					};
				}}
			>
				<label class="flex cursor-pointer items-start gap-4">
					<input
						type="checkbox"
						name="shared"
						checked={data.shared}
						disabled={saving}
						onchange={(e) => {
							track('wrapped-share-toggle', { shared: e.currentTarget.checked });
							e.currentTarget.form?.requestSubmit();
						}}
						class="peer sr-only"
					/>
					<span
						aria-hidden="true"
						class="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-secondary transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
					></span>
					<span>
						<strong class="block">Let others see my Wrapped</strong>
						<span class="text-sm text-muted-foreground">
							Your profile then links to it, and the link below works for anyone. Turn it off to
							hide it again.
						</span>
					</span>
				</label>
				<noscript>
					<button
						class={[button, 'mt-4 border border-input hover:border-primary']}
						data-umami-event="wrapped-share-save"
					>
						Save
					</button>
				</noscript>
			</form>

			{#if form?.error}
				<p role="alert" class="mt-4 flex gap-2 text-destructive">
					<CircleAlertIcon class="mt-0.5 size-5 shrink-0" />{form.error}
				</p>
			{/if}

			{#if data.shared}
				<div class="mt-5 flex flex-wrap items-center gap-3">
					<code class="min-w-0 truncate rounded-md bg-secondary px-3 py-2.5 text-sm">
						{shareUrl}
					</code>
					<button
						type="button"
						onclick={copyLink}
						data-umami-event="wrapped-copy-link"
						class={[button, 'border border-input hover:border-primary']}
					>
						<LinkIcon class="size-4" />{copied ? 'Link copied' : 'Copy link'}
					</button>
				</div>
			{/if}

			{#if data.share}
				<div class="mt-6 flex flex-wrap items-center gap-5 border-t pt-6">
					<img
						src={data.share.src}
						alt="Your {data.year} in one wide card"
						width={data.share.width}
						height={data.share.height}
						loading="lazy"
						class="w-56 rounded-md"
					/>
					<div>
						<p class="text-sm text-muted-foreground">Share your year on Syndicate with everyone</p>
						<a
							href={data.share.download}
							data-umami-event="wrapped-download"
							rel="external"
							class={[button, 'mt-3 border border-input hover:border-primary']}
						>
							<DownloadIcon class="size-4" />Download
						</a>
					</div>
				</div>
			{/if}
		</section>
	{/if}
</div>
