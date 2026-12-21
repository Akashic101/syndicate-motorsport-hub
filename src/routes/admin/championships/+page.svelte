<script lang="ts">
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import ImageIcon from '@lucide/svelte/icons/image';
	import SearchIcon from '@lucide/svelte/icons/search';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { fold } from '#lib/driver-search.ts';
	import { day } from '#lib/format.ts';
	import { adminHref, championshipHref } from '#lib/links.ts';
	import { POSTER_MAX_BYTES, POSTER_TYPES } from '#lib/posters.ts';
	import { positionLabel, TROPHY_MAX_BYTES, TROPHY_POSITIONS } from '#lib/trophies.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let busy = $state<number | string | null>(null);
	let query = $state('');
	let missingOnly = $state(false);

	const shown = $derived.by(() => {
		const q = fold(query);
		return data.championships.filter(
			(c) => (!q || fold(`${c.name} ${c.slug}`).includes(q)) && (!missingOnly || !c.poster_url)
		);
	});
	const withPoster = $derived(data.championships.filter((c) => c.poster_url).length);
	const trophyUrl = $derived(
		new Map(data.trophies.map((t) => [`${t.championship_id}-${t.position}`, t.model_url]))
	);
	// Which form the last answer belongs to: a poster (no position) or one trophy slot.
	const posterForm = (id: number) =>
		form?.id === id && !(form && 'position' in form && form.position);
	const trophyForm = (id: number, p: number) =>
		form?.id === id && !!form && 'position' in form && form.position === p;

	const submit = (id: number | string) => () => {
		busy = id;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update();
			busy = null;
		};
	};
</script>

<svelte:head>
	<title>Championships · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Championships"
	description="Posters and trophies for championships and special events. Posters are shown upright next to the title on the championship's page; trophies on the page and on the profiles of the drivers who won them."
	back={{ href: adminHref(), label: 'Admin' }}
/>

{#if !data.canWrite}
	<p
		role="alert"
		class="mb-6 flex gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4"
	>
		<CircleAlertIcon class="mt-0.5 size-5 shrink-0 text-destructive" />
		SUPABASE_SERVICE_ROLE_KEY isn't set on this site, so nothing can be saved.
	</p>
{/if}

<p class="mb-4 text-sm text-muted-foreground">
	{withPoster} of {data.championships.length} championships have a poster. Upright WebP, JPEG or PNG,
	up to {POSTER_MAX_BYTES / 1024 / 1024} MB.
</p>

<div class="mb-6 flex flex-wrap items-center gap-3">
	<div class="relative min-w-0 flex-1 basis-64">
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
		/>
		<input
			type="search"
			bind:value={query}
			placeholder="Search championships"
			aria-label="Search championships"
			class="min-h-10 w-full rounded-md border border-input bg-background pr-3 pl-9 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
		/>
	</div>
	<label class="flex items-center gap-2 text-sm">
		<input
			type="checkbox"
			bind:checked={missingOnly}
			class="size-4 accent-primary"
			data-umami-event="admin-posters-missing-only"
		/>
		Only without a poster
	</label>
</div>

<ul class="divide-y rounded-lg border bg-card">
	{#each shown as c (c.id)}
		{@const mine = posterForm(c.id)}
		<li class="flex flex-wrap items-start gap-4 px-4 py-4">
			{#if c.poster_url}
				<a
					data-umami-event="admin-poster-open"
					href={c.poster_url}
					target="_blank"
					rel="external noopener"
					class="shrink-0"
				>
					<img
						src={c.poster_url}
						alt="Poster of {c.name}"
						loading="lazy"
						class="h-32 w-auto max-w-24 rounded border object-contain"
					/>
				</a>
			{:else}
				<span
					class="flex h-32 w-16 shrink-0 items-center justify-center rounded border border-dashed text-muted-foreground"
					aria-hidden="true"
				>
					<ImageIcon class="size-5" />
				</span>
			{/if}
			<div class="min-w-0 flex-1 basis-64">
				<a href={championshipHref(c.slug)} class="font-semibold hover:underline">{c.name}</a>
				<p class="text-xs text-muted-foreground">
					{c.status}{#if c.start_date}
						· {day(c.start_date)}{/if}
				</p>
				<form
					method="POST"
					action="?/upload"
					enctype="multipart/form-data"
					use:enhance={submit(c.id)}
					class="mt-3 flex flex-wrap items-center gap-3"
				>
					<input type="hidden" name="id" value={c.id} />
					<input
						name="poster"
						type="file"
						required
						accept={Object.keys(POSTER_TYPES).join(',')}
						aria-label="Poster for {c.name}"
						class="min-w-0 text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-2 file:font-bold"
					/>
					<button
						data-umami-event="admin-poster-upload"
						class="inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
						disabled={!data.canWrite || busy === c.id}
					>
						{busy === c.id ? 'Saving…' : c.poster_url ? 'Replace' : 'Upload'}
					</button>
					{#if c.poster_url}
						<button
							data-umami-event="admin-poster-remove"
							formaction="?/remove"
							formnovalidate
							class="inline-flex min-h-10 items-center rounded-md border border-input px-4 text-sm font-bold hover:border-destructive hover:text-destructive disabled:opacity-50"
							disabled={!data.canWrite || busy === c.id}
						>
							Remove
						</button>
					{/if}
				</form>
				{#if mine && form?.message}
					<p role="alert" class="mt-2 flex gap-2 text-sm text-destructive">
						<CircleAlertIcon class="mt-0.5 size-4 shrink-0" />{form.message}
					</p>
				{:else if mine && (form?.saved || form?.removed)}
					<p role="status" class="mt-2 flex gap-2 text-sm text-primary">
						<CircleCheckIcon class="mt-0.5 size-4 shrink-0" />{form.saved
							? 'Poster saved.'
							: 'Poster removed.'}
					</p>
				{/if}
				<details
					class="mt-4"
					open={data.trophies.some((t) => t.championship_id === c.id) || undefined}
				>
					<summary class="cursor-pointer text-sm font-bold text-primary">
						Trophies ({TROPHY_POSITIONS.filter((p) => trophyUrl.has(`${c.id}-${p}`)).length} of 3)
					</summary>
					<p class="mt-2 text-xs text-muted-foreground">
						3D models (.glb, up to {TROPHY_MAX_BYTES / 1024 / 1024} MB). Drivers placed P1 to P3 get them
						on their profile once the championship is finished.
					</p>
					<ul class="mt-2 grid gap-2">
						{#each TROPHY_POSITIONS as p (p)}
							{@const url = trophyUrl.get(`${c.id}-${p}`)}
							{@const key = `${c.id}-${p}`}
							<li>
								<form
									method="POST"
									action="?/trophy"
									enctype="multipart/form-data"
									use:enhance={submit(key)}
									class="flex flex-wrap items-center gap-3"
								>
									<input type="hidden" name="id" value={c.id} />
									<input type="hidden" name="position" value={p} />
									<span class="w-8 font-bold num">{positionLabel(p)}</span>
									{#if url}
										<a
											href={url}
											target="_blank"
											rel="external noopener"
											class="text-sm link"
											data-umami-event="admin-trophy-open"
										>
											Model
										</a>
									{/if}
									<input
										name="model"
										type="file"
										required
										accept=".glb,model/gltf-binary"
										aria-label="{positionLabel(p)} trophy for {c.name}"
										class="min-w-0 text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:font-bold"
									/>
									<button
										data-umami-event="admin-trophy-upload"
										class="inline-flex min-h-9 items-center rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
										disabled={!data.canWrite || busy === key}
									>
										{busy === key ? 'Saving…' : url ? 'Replace' : 'Upload'}
									</button>
									{#if url}
										<button
											data-umami-event="admin-trophy-remove"
											formaction="?/trophyRemove"
											formnovalidate
											class="inline-flex min-h-9 items-center rounded-md border border-input px-3 text-sm font-bold hover:border-destructive hover:text-destructive disabled:opacity-50"
											disabled={!data.canWrite || busy === key}
										>
											Remove
										</button>
									{/if}
								</form>
								{#if trophyForm(c.id, p) && form?.message}
									<p role="alert" class="mt-1 flex gap-2 text-sm text-destructive">
										<CircleAlertIcon class="mt-0.5 size-4 shrink-0" />{form.message}
									</p>
								{:else if trophyForm(c.id, p)}
									<p role="status" class="mt-1 flex gap-2 text-sm text-primary">
										<CircleCheckIcon class="mt-0.5 size-4 shrink-0" />{form &&
										'trophyRemoved' in form
											? 'Trophy removed.'
											: 'Trophy saved.'}
									</p>
								{/if}
							</li>
						{/each}
					</ul>
				</details>
			</div>
		</li>
	{:else}
		<li class="px-4 py-6 text-sm text-muted-foreground">No championships match.</li>
	{/each}
</ul>
