<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { ruleName, ruleValue } from '#lib/admin-achievements.ts';
	import { adminAchievementsHref, driverHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const picks = new SvelteSet<string>();
	let busy = $state(false);

	// Forget picks that are no longer on the list (awarded or refused).
	$effect(() => {
		const ids = new Set(data.candidates.map((c) => c.id));
		for (const p of picks) if (!ids.has(p)) picks.delete(p);
	});

	const allPicked = $derived(picks.size > 0 && picks.size === data.candidates.length);
	function toggleAll() {
		if (allPicked) picks.clear();
		else for (const c of data.candidates) picks.add(c.id);
	}

	const message = $derived.by(() => {
		if (form?.message) return { ok: false, text: form.message };
		if (form?.awarded != null)
			return {
				ok: true,
				text: `Awarded ${form.awarded} ${form.awarded === 1 ? 'unlock' : 'unlocks'}.`
			};
		if (form?.refused != null)
			return {
				ok: true,
				text: `Refused ${form.refused}. The scrape won't hand ${form.refused === 1 ? 'it' : 'them'} out either.`
			};
		return null;
	});

	const submit = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};

	const button =
		'inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50';
</script>

<svelte:head>
	<title>Check for missing achievements · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Missing achievements"
	description="Drivers who reached an automatic achievement but don't have it yet. Award them now, or refuse them: refused ones aren't handed out by the hourly scrape either."
	back={{ href: adminAchievementsHref(), label: 'Achievements' }}
/>

{#if message}
	<p
		role={message.ok ? 'status' : 'alert'}
		class={[
			'mb-6 flex gap-3 rounded-lg border p-4',
			message.ok ? 'border-primary/50 bg-primary/10' : 'border-destructive/50 bg-destructive/10'
		]}
	>
		{#if message.ok}<CircleCheckIcon class="mt-0.5 size-5 shrink-0 text-primary" />
		{:else}<CircleAlertIcon class="mt-0.5 size-5 shrink-0 text-destructive" />{/if}
		{message.text}
	</p>
{/if}

{#if data.candidates.length}
	<form method="POST" use:enhance={submit}>
		<div
			class="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3"
		>
			<label class="flex min-h-10 items-center gap-2 px-1 font-semibold">
				<input
					type="checkbox"
					class="size-4 accent-primary"
					checked={allPicked}
					indeterminate={picks.size > 0 && !allPicked}
					onchange={toggleAll}
				/>
				{picks.size
					? `${picks.size} of ${data.candidates.length} picked`
					: `${data.candidates.length} missing`}
			</label>
			<span class="flex-1"></span>
			<button
				data-umami-event="admin-check-refuse"
				formaction="?/refuse"
				class={[button, 'border hover:bg-secondary']}
				disabled={busy || !picks.size}
			>
				Refuse picked
			</button>
			<button
				data-umami-event="admin-check-award"
				data-umami-event-scope="picked"
				formaction="?/award"
				class={[button, 'border border-primary text-primary hover:bg-primary/10']}
				disabled={busy || !picks.size}
			>
				Award picked
			</button>
			<button
				data-umami-event="admin-check-award"
				data-umami-event-scope="all"
				formaction="?/award"
				name="all"
				value="1"
				class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
				disabled={busy}
			>
				Award all {data.candidates.length}
			</button>
		</div>

		<ul class="divide-y rounded-lg border bg-card">
			{#each data.candidates as c (c.id)}
				<li>
					<label class="flex cursor-pointer items-center gap-4 px-4 py-3 hover:bg-secondary/50">
						<input
							type="checkbox"
							name="pick"
							value={c.id}
							class="size-4 shrink-0 accent-primary"
							checked={picks.has(c.id)}
							onchange={(e) => (e.currentTarget.checked ? picks.add(c.id) : picks.delete(c.id))}
						/>
						{#if c.icon_url}
							<img src={c.icon_url} alt="" width="36" height="36" class="size-9 rounded" />
						{:else}
							<span class="size-9 rounded bg-secondary" aria-hidden="true"></span>
						{/if}
						<span class="min-w-0 flex-1">
							<span class="block font-semibold">{c.name}</span>
							<span class="text-sm text-muted-foreground">
								<a class="hover:underline" href={driverHref(c.driver_guid)}>{c.driver_name}</a>
								{#if c.rule}
									· {ruleName(c.rule)}: {ruleValue(c.rule, c.value)} (needs {ruleValue(
										c.rule,
										c.threshold ?? 0
									)}){/if}
							</span>
						</span>
					</label>
				</li>
			{/each}
		</ul>
	</form>
{:else}
	<p class="rounded-lg border bg-card p-5 text-muted-foreground">
		Nothing is missing: every driver has the automatic achievements they reached.
	</p>
{/if}
