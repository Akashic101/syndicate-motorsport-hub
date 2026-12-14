<script lang="ts">
	import { enhance } from '$app/forms';
	import AchievementForm from '#lib/components/AchievementForm.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { dateTime } from '#lib/format.ts';
	import { adminAchievementsHref, adminAwardHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const a = $derived(data.achievement);
	let confirm = $state('');
</script>

<svelte:head>
	<title>{a.name} · Achievements · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title={a.name}
	back={{ href: adminAchievementsHref(), label: 'Achievements' }}
	description="{data.unlocked} {data.unlocked === 1 ? 'driver has' : 'drivers have'} it.{a.edited_at
		? ` Last edited ${dateTime(a.edited_at)}${a.edited_by ? ` by ${a.edited_by}` : ''}.`
		: ''}"
/>

{#if a.legacy_id && !a.edited_at}
	<p class="mb-6 max-w-2xl rounded-lg border bg-card p-4 text-sm text-muted-foreground">
		This one still follows the old site: its name, rules and level are copied from there every hour.
		Once you save a change here, the site keeps your version.
	</p>
{/if}

{#key a}
	<AchievementForm
		isNew={false}
		values={form?.values ?? a}
		errors={form?.errors}
		iconUrl={a.icon_url}
		submitLabel="Save changes"
	>
		{#snippet extra()}
			<a href={adminAwardHref()} class="text-sm font-semibold text-primary hover:underline">
				Award it to a driver →
			</a>
		{/snippet}
	</AchievementForm>
{/key}

<section
	aria-labelledby="delete"
	class="mt-12 max-w-2xl rounded-lg border border-destructive/50 p-5"
>
	<h2 id="delete" class="font-bold text-destructive">Delete this achievement</h2>
	<p class="mt-1 text-sm text-muted-foreground">
		Removes it from the site and from all {data.unlocked}
		{data.unlocked === 1 ? 'driver' : 'drivers'} who have it. This can't be undone; the old site won't
		bring it back.
	</p>
	<form method="POST" action="?/delete" use:enhance class="mt-4 flex flex-wrap items-end gap-3">
		<div>
			<label for="confirm" class="mb-1 block text-sm font-bold">
				Type <code>{a.key}</code> to confirm
			</label>
			<input
				id="confirm"
				name="confirm"
				bind:value={confirm}
				autocomplete="off"
				class="min-h-10 rounded-md border bg-background px-3"
			/>
		</div>
		<button
			data-umami-event="admin-achievement-delete"
			class="inline-flex min-h-10 items-center rounded-md bg-destructive px-4 text-sm font-bold text-white disabled:opacity-50"
			disabled={confirm !== a.key}
		>
			Delete
		</button>
	</form>
	{#if form?.deleteError}
		<p role="alert" class="mt-2 text-sm font-semibold text-destructive">{form.deleteError}</p>
	{/if}
</section>
