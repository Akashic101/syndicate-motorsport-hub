<script lang="ts">
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import SearchIcon from '@lucide/svelte/icons/search';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { fold } from '#lib/driver-search.ts';
	import { adminHref, trackHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let busy = $state(false);
	let query = $state('');
	let filter = $state<'all' | 'review' | 'none' | 'fictional' | 'no-link'>('all');

	const FILTERS = {
		all: 'All',
		review: 'Matched automatically',
		none: 'No circuit',
		fictional: 'Fictional',
		'no-link': 'No racingcircuits.info link'
	} as const;

	const shown = $derived.by(() => {
		const q = fold(query);
		return data.tracks.filter((t) => {
			if (q && !fold(`${t.name} ${t.track_name} ${t.circuit?.label ?? ''}`).includes(q))
				return false;
			const c = t.circuit;
			if (filter === 'review') return c?.match_source === 'auto' && !!c.wikidata_id;
			// A folder marked fictional by hand has no circuit on purpose: it isn't left to do.
			const fictional = c?.match_source === 'manual' && !c.wikidata_id;
			if (filter === 'none') return !c?.wikidata_id && !fictional;
			if (filter === 'fictional') return fictional;
			if (filter === 'no-link') return !!c?.wikidata_id && !c.racingcircuits_url;
			return true;
		});
	});
	const counts = $derived({
		matched: data.tracks.filter((t) => t.circuit?.wikidata_id).length,
		links: data.tracks.filter((t) => t.circuit?.racingcircuits_url).length
	});

	const submit = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};

	const field =
		'min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50';
	const button =
		'inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50';
</script>

<svelte:head>
	<title>Circuits · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Circuits"
	description="Which real circuit each track is based on. The hourly sync matches new tracks on Wikidata; correct a match here, mark fictional tracks, and add the racingcircuits.info page."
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
	{data.tracks.length} tracks · {counts.matched} matched to a real circuit · {counts.links} with a racingcircuits.info
	page
</p>

<div class="mb-4 flex flex-wrap items-center gap-2">
	<label class="relative min-w-60 flex-1">
		<span class="sr-only">Search tracks</span>
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
		/>
		<input type="search" bind:value={query} placeholder="Search tracks" class={[field, 'pl-9']} />
	</label>
	<div class="flex flex-wrap gap-1" role="group" aria-label="Show">
		{#each Object.entries(FILTERS) as [key, label] (key)}
			<button
				data-umami-event="admin-circuits-filter"
				data-umami-event-filter={key}
				type="button"
				aria-pressed={filter === key}
				onclick={() => (filter = key as typeof filter)}
				class="min-h-10 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:bg-secondary aria-pressed:bg-secondary aria-pressed:text-foreground"
			>
				{label}
			</button>
		{/each}
	</div>
</div>

<ul class="divide-y rounded-lg border bg-card">
	{#each shown as t (t.track_name)}
		{@const c = t.circuit}
		{@const mine = form?.track === t.track_name}
		<li class="px-4 py-3">
			<details open={mine && !!form?.message}>
				<summary class="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
					<span class="min-w-0 flex-1 basis-56">
						<a href={trackHref(t.track_name)} class="font-semibold hover:underline">{t.name}</a>
						<span class="ml-2 font-mono text-xs text-muted-foreground">{t.track_name}</span>
					</span>
					<span class="min-w-0 basis-64 text-sm">
						{#if c?.wikidata_id}
							<a
								data-umami-event="admin-circuit-wikidata"
								href="https://www.wikidata.org/wiki/{c.wikidata_id}"
								rel="external noopener"
								target="_blank"
								class="hover:underline"
							>
								{c.label ?? c.wikidata_id}
							</a>
							<span class="text-xs text-muted-foreground">
								{c.match_source === 'manual' ? 'set by hand' : 'automatic'}
							</span>
						{:else if c?.match_source === 'manual'}
							<span class="text-muted-foreground">No real circuit</span>
						{:else if c}
							<span class="text-muted-foreground">Not found on Wikidata</span>
						{:else}
							<span class="text-muted-foreground">Not looked up yet</span>
						{/if}
					</span>
					<span class="text-xs text-muted-foreground">
						{c?.racingcircuits_url ? 'racingcircuits.info ✓' : ''}
					</span>
				</summary>

				<form
					method="POST"
					action="?/save"
					use:enhance={submit}
					class="mt-4 grid gap-4 sm:grid-cols-2"
				>
					<input type="hidden" name="track" value={t.track_name} />
					<div>
						<label for="circuit-{t.track_name}" class="text-sm font-semibold"> Real circuit </label>
						<input
							id="circuit-{t.track_name}"
							name="circuit"
							value={c?.wikidata_id ?? ''}
							placeholder="Q172851, or a Wikidata or English Wikipedia link"
							autocomplete="off"
							class={[field, 'mt-1.5']}
						/>
						<label class="mt-2 flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								name="none"
								checked={c?.match_source === 'manual' && !c.wikidata_id}
								class="size-4 accent-primary"
							/>
							Fictional, or no real circuit
						</label>
					</div>
					<div>
						<label for="rc-{t.track_name}" class="text-sm font-semibold">
							racingcircuits.info page
						</label>
						<input
							id="rc-{t.track_name}"
							name="racingcircuits"
							value={c?.racingcircuits_url ?? ''}
							placeholder="https://www.racingcircuits.info/…"
							autocomplete="off"
							class={[field, 'mt-1.5']}
						/>
					</div>
					<div class="flex flex-wrap items-center gap-2 sm:col-span-2">
						<button
							data-umami-event="admin-circuit-save"
							class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
							disabled={busy || !data.canWrite}
						>
							Save
						</button>
						{#if c?.match_source === 'manual'}
							<button
								data-umami-event="admin-circuit-reset"
								formaction="?/reset"
								class={[button, 'border hover:bg-secondary']}
								disabled={busy || !data.canWrite}
							>
								Let the sync match it again
							</button>
						{/if}
						{#if mine && form?.message}
							<p role="alert" class="flex items-center gap-2 text-sm text-destructive">
								<CircleAlertIcon class="size-4 shrink-0" />{form.message}
							</p>
						{:else if mine && (form?.saved || form?.reset)}
							<p role="status" class="flex items-center gap-2 text-sm text-primary">
								<CircleCheckIcon class="size-4" />{form.reset
									? 'Handed back to the sync.'
									: 'Saved.'}
							</p>
						{/if}
						{#if c?.updated_by}
							<span class="ml-auto text-xs text-muted-foreground">
								Last changed by {c.updated_by}
							</span>
						{/if}
					</div>
				</form>
			</details>
		</li>
	{:else}
		<li class="px-4 py-6 text-center text-muted-foreground">No track matches.</li>
	{/each}
</ul>
