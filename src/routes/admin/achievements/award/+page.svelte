<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import DriverPicker from '#lib/components/DriverPicker.svelte';
	import type { PickableDriver } from '#lib/driver-search.ts';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import XIcon from '@lucide/svelte/icons/x';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import { ruleLabel } from '#lib/admin-achievements.ts';
	import { day } from '#lib/format.ts';
	import { adminAchievementsHref, adminAwardHref, driverHref } from '#lib/links.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let busy = $state(false);
	// Follows the page (e.g. after picking), but stays editable.
	let search = $derived(data.q || data.driver?.name || '');
	const submit = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};

	const names = $derived(new Map(data.achievements.map((a) => [a.key, a.name])));
	const unlocked = $derived(new Map(data.unlocks.map((u) => [u.achievement_key, u])));

	const SOURCE: Record<string, string> = {
		auto: 'automatically',
		admin: 'by hand',
		legacy: 'on the old site'
	};

	const message = $derived.by(() => {
		if (form && 'many' in form) return null;
		if (form?.message) return { ok: false, text: form.message };
		if (form?.awarded)
			return { ok: true, text: `Awarded “${names.get(form.awarded) ?? form.awarded}”.` };
		if (form?.revoked)
			return { ok: true, text: `Took away “${names.get(form.revoked) ?? form.revoked}”.` };
		return null;
	});
	const revoked = $derived(new Map(data.revoked.map((r) => [r.achievement_key, r])));

	// Award one achievement to several drivers.
	let manyKey = $state('');
	let manySearch = $state('');
	let manyPasted = $state('');
	let manyDrivers = $state<PickableDriver[]>([]);
	let manyBusy = $state(false);
	const pastedIds = $derived(manyPasted.match(/\b7656119\d{10}\b/g) ?? []);
	const pastedCount = $derived(new Set(pastedIds).size);
	// Who gets it: picked and pasted, each once.
	const manyTotal = $derived(new Set([...manyDrivers.map((d) => d.guid), ...pastedIds]).size);
	function addDriver(d: PickableDriver) {
		if (!manyDrivers.some((x) => x.guid === d.guid)) manyDrivers = [...manyDrivers, d];
		manySearch = '';
	}
	const manyMessage = $derived.by(() => {
		if (!form || !('many' in form)) return null;
		if (form.message) return { ok: false, text: form.message };
		if ('awardedMany' in form && form.awardedMany) {
			const r = form.awardedMany;
			const parts = [
				`Awarded “${names.get(r.key) ?? r.key}” to ${r.awarded} ${r.awarded === 1 ? 'driver' : 'drivers'}.`
			];
			if (r.already) parts.push(`${r.already} already had it.`);
			if (r.unknown.length)
				parts.push(`Not found (no results on our servers): ${r.unknown.join(', ')}.`);
			return { ok: true, text: parts.join(' ') };
		}
		return null;
	});

	const button =
		'inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50';
</script>

<svelte:head>
	<title>Award or take away · Achievements · Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	title="Award or take away"
	description="Give a driver an achievement by hand, or take one away. Taken-away achievements aren't handed out again automatically until a Mod awards them."
	back={{ href: adminAchievementsHref(), label: 'Achievements' }}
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

<div class="grid gap-12">
	<section aria-labelledby="award">
		<SectionTitle id="award" title="Driver" />
		<form method="GET" class="flex flex-wrap gap-2" data-sveltekit-keepfocus>
			<label class="sr-only" for="q">Driver name or Steam id</label>
			<div class="min-w-0 flex-1">
				<DriverPicker
					id="q"
					name="q"
					drivers={data.drivers}
					bind:value={search}
					onpick={(d: PickableDriver) => goto(adminAwardHref({ driver: d.guid }))}
					placeholder="Driver name or Steam id"
					class="min-h-10 w-full rounded-md border bg-background px-3"
				/>
			</div>
			<button
				data-umami-event="admin-award-find-driver"
				class={[button, 'border hover:bg-secondary']}
			>
				Find driver
			</button>
		</form>

		{#if data.matches}
			{#if data.matches.length}
				<ul class="mt-3 flex flex-wrap gap-2">
					{#each data.matches as d (d.guid)}
						<li>
							<a
								href={adminAwardHref({ q: data.q, driver: d.guid })}
								aria-current={data.driver?.guid === d.guid ? 'true' : undefined}
								class="inline-flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm font-semibold hover:bg-secondary aria-[current]:border-primary aria-[current]:text-primary"
							>
								{d.name}
								<span class="font-normal text-muted-foreground">{d.races ?? 0} races</span>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-3 text-muted-foreground">No driver matches “{data.q}”.</p>
			{/if}
		{/if}

		{#if data.driver}
			{@const d = data.driver}
			<div class="mt-6 rounded-lg border bg-card">
				<div class="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
					<h3 class="text-lg font-bold">
						<a class="hover:underline" href={driverHref(d.guid)}>{d.name}</a>
					</h3>
					<span class="text-sm text-muted-foreground">
						{unlocked.size} of {data.achievements.length} unlocked
					</span>
				</div>
				<ul class="divide-y">
					{#each data.achievements as a (a.key)}
						{@const u = unlocked.get(a.key)}
						<li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
							{#if a.icon_url}
								<img
									src={a.icon_url}
									alt=""
									width="40"
									height="40"
									class={['size-10 rounded', !u && 'opacity-40 grayscale']}
								/>
							{:else}
								<span class="size-10 rounded bg-secondary" aria-hidden="true"></span>
							{/if}
							<div class="min-w-0 flex-1 basis-48">
								<p class="font-semibold">
									{a.name}{#if a.hidden}<span class="ml-2 text-xs text-muted-foreground">
											hidden
										</span>{/if}
								</p>
								<p class="text-sm text-muted-foreground">{a.description}</p>
								<p class="text-xs text-muted-foreground">{ruleLabel(a.rule, a.threshold)}</p>
							</div>
							{#if u}
								<span class="text-sm text-muted-foreground">
									Unlocked {day(u.unlocked_at)}
									{SOURCE[u.source] ?? u.source}{#if u.awarded_by}
										({u.awarded_by}){/if}
								</span>
								<form method="POST" action="?/revoke" use:enhance={submit}>
									<input type="hidden" name="driver" value={d.guid} />
									<input type="hidden" name="key" value={a.key} />
									<button
										data-umami-event="admin-award-revoke"
										data-umami-event-achievement={a.key}
										class={[button, 'border hover:bg-secondary']}
										disabled={busy || !data.canWrite}
									>
										Take away
									</button>
								</form>
							{:else}
								{@const r = revoked.get(a.key)}
								{#if r}
									<span class="text-sm text-muted-foreground">
										Taken away {day(r.revoked_at)}{#if r.revoked_by}
											by {r.revoked_by}{/if}
									</span>
								{/if}
								<form method="POST" action="?/award" use:enhance={submit}>
									<input type="hidden" name="driver" value={d.guid} />
									<input type="hidden" name="key" value={a.key} />
									<button
										data-umami-event="admin-award-give"
										data-umami-event-achievement={a.key}
										class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
										disabled={busy || !data.canWrite}
									>
										Award
									</button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>

	<section aria-labelledby="award-many">
		<SectionTitle id="award-many" title="Award to several drivers" />
		<p class="-mt-2 mb-4 text-sm text-muted-foreground">
			Pick one achievement and the drivers who get it. Drivers who already have it are skipped.
		</p>
		<form
			method="POST"
			action="?/awardMany"
			class="grid gap-4 rounded-lg border bg-card p-4"
			use:enhance={() => {
				manyBusy = true;
				return async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'success') {
						manyDrivers = [];
						manyPasted = '';
					}
					manyBusy = false;
				};
			}}
		>
			<div>
				<label for="many-key" class="text-sm font-bold">Achievement</label>
				<select
					id="many-key"
					name="key"
					required
					bind:value={manyKey}
					class="mt-1.5 min-h-10 w-full rounded-md border bg-background px-3"
				>
					<option value="" disabled>Choose an achievement</option>
					{#each data.achievements as a (a.key)}
						<option value={a.key}>{a.name}{a.hidden ? ' (hidden)' : ''}</option>
					{/each}
				</select>
			</div>

			<div>
				<label for="many-q" class="text-sm font-bold">Add drivers</label>
				<div class="mt-1.5">
					<DriverPicker
						id="many-q"
						drivers={data.drivers}
						bind:value={manySearch}
						onpick={addDriver}
						placeholder="Type a name and pick the driver"
						class="min-h-10 w-full rounded-md border bg-background px-3"
					/>
				</div>
				{#if manyDrivers.length}
					<ul aria-label="Drivers who get it" class="mt-3 flex flex-wrap gap-2">
						{#each manyDrivers as d (d.guid)}
							<li
								class="inline-flex min-h-9 items-center gap-1 rounded-full border bg-secondary pr-1 pl-3 text-sm font-semibold"
							>
								<input type="hidden" name="driver" value={d.guid} />
								{d.name}
								<button
									type="button"
									onclick={() => (manyDrivers = manyDrivers.filter((x) => x.guid !== d.guid))}
									aria-label="Remove {d.name}"
									class="grid size-7 place-items-center rounded-full hover:bg-background"
								>
									<XIcon class="size-3.5" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div>
				<label for="many-pasted" class="text-sm font-bold">Or paste Steam ids</label>
				<textarea
					id="many-pasted"
					name="pasted"
					rows="3"
					bind:value={manyPasted}
					placeholder="76561198000000000, one per line or from a list"
					class="mt-1.5 w-full resize-y rounded-md border bg-background px-3 py-2 font-mono text-sm"
				></textarea>
				<p class="mt-1 text-xs text-muted-foreground">
					Any 17-digit Steam id in the text counts{#if pastedCount}: {pastedCount} found{/if}.
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-3">
				<button
					data-umami-event="admin-award-many"
					class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
					disabled={manyBusy || !data.canWrite || !manyKey || !manyTotal}
				>
					{manyBusy
						? 'Awarding…'
						: `Award to ${manyTotal} ${manyTotal === 1 ? 'driver' : 'drivers'}`}
				</button>
			</div>
			{#if manyMessage}
				<p
					role={manyMessage.ok ? 'status' : 'alert'}
					class={['flex gap-2 text-sm', manyMessage.ok ? 'text-primary' : 'text-destructive']}
				>
					{#if manyMessage.ok}<CircleCheckIcon class="mt-0.5 size-4 shrink-0" />
					{:else}<CircleAlertIcon class="mt-0.5 size-4 shrink-0" />{/if}
					{manyMessage.text}
				</p>
			{/if}
		</form>
	</section>

	<section aria-labelledby="recent">
		<SectionTitle id="recent" title="Recently awarded by hand" />
		{#if data.recent.length}
			<ul class="divide-y rounded-lg border bg-card text-sm">
				{#each data.recent as r (r.driver_guid + r.achievement_key)}
					<li class="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-2.5">
						<span>
							<a
								class="font-semibold hover:underline"
								href={adminAwardHref({ driver: r.driver_guid })}
							>
								{r.driver_name}
							</a>
							· {names.get(r.achievement_key) ?? r.achievement_key}
						</span>
						<span class="text-muted-foreground">
							{day(r.unlocked_at)}{#if r.awarded_by}
								· by {r.awarded_by}{/if}
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-muted-foreground">No achievements have been awarded by hand yet.</p>
		{/if}
	</section>
</div>
