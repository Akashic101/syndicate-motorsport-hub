<script lang="ts">
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { LEVELS, ruleLabel } from '#lib/admin-achievements.ts';
	import {
		adminAchievementCheckHref,
		adminAchievementEditHref,
		adminAchievementNewHref,
		adminAwardHref,
		adminHref
	} from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let busy = $state<string | null>(null);

	const DONE: Record<string, string> = {
		created: 'Created',
		saved: 'Saved',
		deleted: 'Deleted'
	};

	const message = $derived.by(() => {
		if (form?.message) return { ok: false, text: form.message };
		if (form?.toggled)
			return {
				ok: true,
				text: `“${form.toggled.name}” is now ${form.toggled.hidden ? 'hidden until unlocked' : 'visible to everyone'}.`
			};
		if (data.done && DONE[data.done])
			return { ok: true, text: `${DONE[data.done]} “${data.name ?? ''}”.` };
		return null;
	});

	const button =
		'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50';
</script>

<svelte:head>
	<title>Achievements · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Achievements"
	description="{data.achievements
		.length} achievements. Edit, hide or delete them, or create new ones."
	back={{ href: adminHref(), label: 'Admin' }}
>
	{#snippet actions()}
		<a href={adminAchievementCheckHref()} class={[button, 'border hover:bg-secondary']}>
			Check for missing
		</a>
		<a href={adminAwardHref()} class={[button, 'border hover:bg-secondary']}>
			Award or take away
		</a>
		<a
			href={adminAchievementNewHref()}
			class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
		>
			<PlusIcon class="size-4" />New achievement
		</a>
	{/snippet}
</PageHeader>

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

<ul class="divide-y rounded-lg border bg-card">
	{#each data.achievements as a (a.key)}
		<li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
			{#if a.icon_url}
				<img src={a.icon_url} alt="" width="40" height="40" class="size-10 rounded" />
			{:else}
				<span class="size-10 rounded bg-secondary" aria-hidden="true"></span>
			{/if}
			<div class="min-w-0 flex-1 basis-56">
				<p class="font-semibold">
					<a class="hover:underline" href={adminAchievementEditHref(a.key)}>{a.name}</a>
					{#if a.hidden}
						<span class="ml-1 rounded bg-secondary px-1.5 py-0.5 text-xs font-bold">Hidden</span>
					{/if}
				</p>
				<p class="text-sm text-muted-foreground">{a.description}</p>
				<p class="text-xs text-muted-foreground">
					{a.category} · {LEVELS[a.level - 1] ?? `Level ${a.level}`} · {ruleLabel(
						a.rule,
						a.threshold
					)} · {a.unlocked}
					{a.unlocked === 1 ? 'driver' : 'drivers'}{#if a.edited_by}
						· edited by {a.edited_by}{/if}
				</p>
			</div>
			<form
				method="POST"
				action="?/hidden"
				use:enhance={() => {
					busy = a.key;
					return async ({ update }) => {
						await update();
						busy = null;
					};
				}}
			>
				<input type="hidden" name="key" value={a.key} />
				<input type="hidden" name="hidden" value={String(!a.hidden)} />
				<button
					data-umami-event="admin-achievement-visibility"
					data-umami-event-action={a.hidden ? 'show' : 'hide'}
					class={[button, 'border hover:bg-secondary']}
					disabled={busy !== null}
					aria-label="{a.hidden ? 'Show' : 'Hide'} {a.name}"
				>
					{#if a.hidden}<EyeIcon class="size-4" />Show{:else}<EyeOffIcon class="size-4" />Hide{/if}
				</button>
			</form>
			<a href={adminAchievementEditHref(a.key)} class={[button, 'border hover:bg-secondary']}>
				Edit
			</a>
		</li>
	{/each}
</ul>
