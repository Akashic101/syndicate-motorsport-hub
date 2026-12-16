<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { site } from '#lib/site.ts';

	/**
	 * Link previews (Discord, Bluesky, WhatsApp …): description, Open Graph and Twitter tags.
	 * The page keeps its own <title>. image: the path of its preview image (see /og), else the
	 * site card.
	 */
	let {
		title,
		description,
		image
	}: { title: string; description?: string | null; image?: string | null } = $props();

	const origin = $derived(page.url.origin);
	const imageUrl = $derived(new URL(image ?? resolve('/og/site'), origin).href);
</script>

<svelte:head>
	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
	{/if}
	<meta property="og:site_name" content={site.name} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	<meta property="og:url" content={origin + page.url.pathname + page.url.search} />
	<meta property="og:image" content={imageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={title} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="theme-color" content="#4ddfcc" />
</svelte:head>
