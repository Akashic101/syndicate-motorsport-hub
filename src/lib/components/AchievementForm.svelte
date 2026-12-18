<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import {
		CATEGORIES,
		ICON_MAX_BYTES,
		LEVELS,
		RULES,
		SAFETY,
		ruleName,
		type AchievementInput
	} from '#lib/admin-achievements.ts';

	/** Create or edit an achievement (admin pages). Posts to the page's default action. */
	let {
		values,
		errors = {},
		isNew,
		iconUrl = null,
		submitLabel,
		extra
	}: {
		values: Partial<AchievementInput>;
		errors?: Partial<Record<keyof AchievementInput | 'icon', string>>;
		isNew: boolean;
		iconUrl?: string | null;
		submitLabel: string;
		extra?: Snippet;
	} = $props();

	// Follows the chosen rule, so the threshold field fits it (a number, or a safety rating).
	// svelte-ignore state_referenced_locally
	let rule = $state(values.rule ?? '');
	let busy = $state(false);

	const field = 'min-h-10 w-full rounded-md border bg-background px-3';
	const label = 'mb-1 block text-sm font-bold';
	const hint = 'mt-1 text-xs text-muted-foreground';
	const bad = 'mt-1 text-sm font-semibold text-destructive';
</script>

{#snippet problem(name: keyof AchievementInput | 'icon')}
	{#if errors[name]}<p class={bad} id="{name}-error">{errors[name]}</p>{/if}
{/snippet}

<form
	method="POST"
	action="?/save"
	enctype="multipart/form-data"
	class="grid max-w-2xl gap-5"
	use:enhance={() => {
		busy = true;
		return async ({ update }) => {
			await update({ reset: false });
			busy = false;
		};
	}}
>
	<div class="grid gap-5 sm:grid-cols-2">
		<div>
			<label class={label} for="name">Name</label>
			<input
				id="name"
				name="name"
				required
				maxlength="80"
				value={values.name ?? ''}
				class={field}
				aria-invalid={!!errors.name}
			/>
			{@render problem('name')}
		</div>
		<div>
			<label class={label} for="key">Key</label>
			{#if isNew}
				<input
					id="key"
					name="key"
					maxlength="60"
					pattern="[a-z0-9_]+"
					placeholder="made from the name"
					value={values.key ?? ''}
					class={field}
					aria-invalid={!!errors.key}
				/>
				<p class={hint}>Lowercase letters, digits and _. Can't be changed later.</p>
			{:else}
				<input id="key" value={values.key} readonly class={[field, 'text-muted-foreground']} />
			{/if}
			{@render problem('key')}
		</div>
	</div>

	<div>
		<label class={label} for="description">Description</label>
		<textarea
			id="description"
			name="description"
			required
			maxlength="300"
			rows="2"
			class={[field, 'py-2']}
			aria-invalid={!!errors.description}>{values.description ?? ''}</textarea
		>
		{@render problem('description')}
	</div>

	<div class="grid gap-5 sm:grid-cols-3">
		<div>
			<label class={label} for="category">Category</label>
			<select id="category" name="category" class={field} value={values.category ?? 'special'}>
				{#each CATEGORIES as c (c)}<option value={c}>{c}</option>{/each}
			</select>
			{@render problem('category')}
		</div>
		<div>
			<label class={label} for="level">Level</label>
			<select id="level" name="level" class={field} value={String(values.level ?? 1)}>
				{#each LEVELS as l, i (l)}<option value={String(i + 1)}>{l}</option>{/each}
			</select>
			{@render problem('level')}
		</div>
		<div>
			<label class={label} for="sort_order">Order</label>
			<input
				id="sort_order"
				name="sort_order"
				type="number"
				step="1"
				value={values.sort_order ?? 0}
				class={field}
			/>
			<p class={hint}>Lower comes first on profiles.</p>
			{@render problem('sort_order')}
		</div>
	</div>

	<fieldset class="grid gap-5 rounded-lg border p-4 sm:grid-cols-2">
		<legend class="px-1 text-sm font-bold">How it's unlocked</legend>
		<div>
			<label class={label} for="rule">Counts</label>
			<select id="rule" name="rule" class={field} bind:value={rule}>
				<option value="">Nothing: awarded by hand only</option>
				{#each RULES as r (r)}<option value={r}>{ruleName(r)}</option>{/each}
			</select>
			{@render problem('rule')}
		</div>
		{#if rule}
			<div>
				<label class={label} for="threshold">
					{rule === 'safety' ? 'At least' : 'Needed'}
				</label>
				{#if rule === 'safety'}
					<select
						id="threshold"
						name="threshold"
						class={field}
						value={String(values.threshold ?? 3)}
					>
						{#each SAFETY as s, i (s)}<option value={String(i + 1)}>
								Safety rating {s}
							</option>{/each}
					</select>
				{:else if rule === 'consistency'}
					<div class="flex items-center gap-2">
						<input
							id="threshold"
							name="threshold"
							type="number"
							min="0.01"
							max="100"
							step="0.01"
							required
							value={values.threshold != null ? (values.threshold / 100).toFixed(2) : '99.50'}
							class={field}
							aria-invalid={!!errors.threshold}
						/>
						<span class="text-sm text-muted-foreground">% in a finished race</span>
					</div>
				{:else}
					<input
						id="threshold"
						name="threshold"
						type="number"
						min="1"
						step="1"
						required
						value={values.threshold ?? ''}
						class={field}
						aria-invalid={!!errors.threshold}
					/>
				{/if}
				{@render problem('threshold')}
			</div>
			<p class="text-sm text-muted-foreground sm:col-span-2">
				Drivers who reach it get it automatically after the next scrape, or when a Mod approves it
				under “Check for missing”.
			</p>
		{/if}
	</fieldset>

	<label class="flex items-start gap-3">
		<input
			type="checkbox"
			name="hidden"
			checked={values.hidden ?? false}
			class="mt-1 size-4 accent-primary"
		/>
		<span>
			<span class="font-bold">Hidden</span>
			<span class="block text-sm text-muted-foreground">
				Name, description and icon stay secret until a driver unlocks it.
			</span>
		</span>
	</label>

	<div>
		<label class={label} for="icon">Icon</label>
		<div class="flex items-center gap-4">
			{#if iconUrl}
				<img src={iconUrl} alt="Current icon" width="56" height="56" class="size-14 rounded" />
			{/if}
			<input
				id="icon"
				name="icon"
				type="file"
				accept="image/webp,image/png"
				class="min-w-0 text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-2 file:font-bold"
			/>
		</div>
		<p class={hint}>
			Square WebP or PNG, up to {ICON_MAX_BYTES / 1024 / 1024} MB.{#if iconUrl}
				Leave empty to keep the current icon.{/if}
		</p>
		{@render problem('icon')}
	</div>

	<div class="flex flex-wrap items-center gap-3">
		<button
			data-umami-event="admin-achievement-save"
			data-umami-event-mode={submitLabel}
			class="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
			disabled={busy}
		>
			{busy ? 'Saving…' : submitLabel}
		</button>
		{@render extra?.()}
	</div>
</form>
