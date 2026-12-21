<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { day } from '#lib/format.ts';
	import { driverHref } from '#lib/links.ts';
	import { site } from '#lib/site.ts';
	import { HARDWARE, HARDWARE_GROUPS, HARDWARE_MAX } from '#lib/hardware.ts';
	import { BIO_MAX, SOCIALS } from '#lib/socials.ts';
	import { positionLabel, SHOWCASE_TROPHIES } from '#lib/trophies.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let saving = $state(false);
	let savingTrophies = $state(false);
	// The trophy case: picked ones first, in their order, then the others (newest first).
	const trophyList = $derived.by(() => {
		if (!data.signedIn) return [];
		const pinned = data.pinnedTrophies;
		const rank = (id: number) => (pinned.includes(id) ? pinned.indexOf(id) : pinned.length);
		return [...data.trophies].sort((a, b) => rank(a.id) - rank(b.id));
	});
	let picked = $derived(data.signedIn ? data.pinnedTrophies : []);
	const full = $derived(picked.length >= SHOWCASE_TROPHIES);
	function toggle(id: number, on: boolean) {
		picked = on ? [...picked, id] : picked.filter((p) => p !== id);
	}
	// What was sent comes back when saving fails, so nothing typed is lost.
	const values = $derived(
		form && 'values' in form && form.values
			? form.values
			: {
					bio: data.profile?.bio ?? '',
					youtube: data.profile?.youtube ?? '',
					twitch: data.profile?.twitch ?? '',
					bluesky: data.profile?.bluesky ?? '',
					showSteam: data.profile?.showSteam ?? false,
					hardware: data.profile?.hardware ?? {}
				}
	);
	const fieldErrors = $derived<Record<string, string>>(
		(form && 'errors' in form && form.errors) || {}
	);
	// Follows what's saved, and is overwritten while typing (for the character count).
	let bio = $derived(values.bio);

	const errors: Record<string, string> = {
		discord: "Signing in with Discord didn't work. Please try again.",
		access_denied: 'Signing in with Discord was cancelled.',
		'signed-out': 'You were signed out while linking Steam. Sign in and try again.',
		'no-account':
			"Your account isn't set up yet. Sign out and in again; if that doesn't help, tell us on Discord.",
		'steam-off': "Linking Steam isn't switched on yet. Please try again later.",
		'steam-expired': 'That Steam sign-in took too long or came from another tab. Please try again.',
		'steam-cancelled': 'Linking Steam was cancelled.',
		steam: "Steam couldn't confirm the sign-in. Please try again.",
		'steam-down': "Steam didn't answer. Please try again in a few minutes.",
		'steam-taken':
			'That Steam account is already linked to another Discord account. If it is yours, ask an admin on Discord.',
		'steam-save': 'Steam confirmed it, but saving the link failed. Please try again.'
	};

	const error = $derived.by(() => {
		const code = page.url.searchParams.get('error');
		return code ? (errors[code] ?? errors.discord) : null;
	});
	const linked = $derived(page.url.searchParams.has('linked'));

	const linkedVia: Record<string, string> = {
		steam_openid: 'signed in with Steam',
		legacy: 'carried over from the old site',
		admin: 'set by an admin'
	};

	const field =
		'w-full rounded-md border border-input bg-background px-3 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive';
	const button =
		'inline-flex min-h-11 items-center justify-center rounded-md px-5 font-bold disabled:cursor-not-allowed disabled:opacity-50';
</script>

<svelte:head>
	<title>{data.signedIn ? 'Settings' : 'Sign in'} · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto max-w-2xl">
	<p class="eyebrow text-primary">Settings</p>
	<h1 class="mt-3 display text-4xl sm:text-5xl">{data.signedIn ? 'Settings' : 'Sign in'}</h1>

	{#if error}
		<p
			role="alert"
			class="mt-6 flex gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4"
		>
			<CircleAlertIcon class="mt-0.5 size-5 shrink-0 text-destructive" />{error}
		</p>
	{:else if linked}
		<p role="status" class="mt-6 flex gap-3 rounded-lg border border-primary/50 bg-primary/10 p-4">
			<CircleCheckIcon class="mt-0.5 size-5 shrink-0 text-primary" />Steam is linked. Your results
			are now yours.
		</p>
	{/if}

	{#if !data.signedIn}
		<p class="mt-4 text-lg text-muted-foreground">
			Sign in with the Discord account you use on our server. Then link your Steam account once, so
			the site knows which results are yours.
		</p>
		<form method="POST" action={resolve('/auth/discord')} class="mt-8">
			<!-- /auth/discord only follows same-site paths (safeNext). -->
			<input
				type="hidden"
				name="next"
				value={page.url.searchParams.get('next') ?? resolve('/settings')}
			/>
			<button
				data-umami-event="sign-in"
				data-umami-event-place="settings"
				class={[button, 'bg-[#5865F2] text-white hover:bg-[#4752c4]']}
			>
				Sign in with Discord
			</button>
		</form>
		<p class="mt-4 text-sm text-muted-foreground">
			Not on our Discord yet?
			<a
				data-umami-event="join-discord"
				data-umami-event-place="settings"
				href={site.discordInvite}
				rel="external noopener"
				class="text-primary hover:underline"
			>
				Join the grid
			</a>
		</p>
	{:else}
		<section aria-labelledby="discord" class="mt-8 rounded-lg border bg-card p-6">
			<h2 id="discord" class="eyebrow text-muted-foreground">Discord</h2>
			<div class="mt-4 flex flex-wrap items-center gap-4">
				{#if data.avatarUrl}
					<img src={data.avatarUrl} alt="" class="size-12 rounded-full" width="48" height="48" />
				{/if}
				<p class="flex-1 text-lg font-bold">{data.name}</p>
				<form method="POST" action={resolve('/auth/signout')}>
					<button
						data-umami-event="sign-out"
						data-umami-event-place="settings"
						class={[button, 'border border-input hover:border-primary']}
					>
						Sign out
					</button>
				</form>
			</div>
		</section>

		<section aria-labelledby="steam" class="mt-4 rounded-lg border bg-card p-6">
			<h2 id="steam" class="eyebrow text-muted-foreground">Steam</h2>
			{#if data.steam}
				<p class="mt-4 text-lg">
					Linked to
					<a
						data-umami-event="steam-profile-link"
						data-umami-event-place="settings"
						href="https://steamcommunity.com/profiles/{data.steam.guid}"
						rel="external noopener"
						class="font-bold text-primary hover:underline"
					>
						{data.steam.driverName ?? data.steam.guid}
					</a>
				</p>
				<p class="mt-1 text-sm text-muted-foreground">
					{linkedVia[data.steam.source ?? ''] ?? 'Linked'}{#if data.steam.linkedAt}
						· {day(data.steam.linkedAt)}{/if}. Wrong account? A link can only be changed by an
					admin, so ask on Discord.
				</p>
			{:else}
				<p class="mt-4">
					Link your Steam account once. It's how the site knows which results, Wrapped and settings
					are yours.
				</p>
				<p class="mt-2 text-sm text-muted-foreground">
					You sign in on Steam's own page. Steam only tells us your Steam ID; we never see your
					password.
				</p>
				<form method="POST" action={resolve('/auth/steam')} class="mt-6">
					<button
						data-umami-event="steam-link"
						class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
						disabled={!data.canLinkSteam || !data.hasAccount}
					>
						Link Steam account
					</button>
				</form>
				{#if !data.canLinkSteam}
					<p class="mt-2 text-sm text-muted-foreground">Linking Steam isn't switched on yet.</p>
				{/if}
			{/if}
		</section>

		{#if data.steam && data.profile}
			<section aria-labelledby="profile" class="mt-4 rounded-lg border bg-card p-6">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<h2 id="profile" class="eyebrow text-muted-foreground">Public profile</h2>
					<a href={driverHref(data.steam.guid)} class="text-sm font-semibold link">
						View your profile
					</a>
				</div>
				<p class="mt-4 text-sm text-muted-foreground">
					Shown on your driver page to everyone who visits it. Leave a field empty to hide it.
				</p>
				<form
					method="POST"
					action="?/profile"
					class="mt-6 grid gap-5"
					use:enhance={() => {
						saving = true;
						return async ({ update }) => {
							await update({ reset: false });
							saving = false;
						};
					}}
				>
					<div>
						<label for="bio" class="font-bold">About you</label>
						<textarea
							id="bio"
							name="bio"
							rows="4"
							maxlength={BIO_MAX}
							bind:value={bio}
							placeholder="Where you race from, your favourite car, what you're chasing this season…"
							aria-invalid={!!fieldErrors.bio}
							aria-describedby="bio-hint"
							class={[field, 'mt-2 min-h-28 resize-y py-2.5']}></textarea>
						<p id="bio-hint" class="mt-1 text-right text-sm text-muted-foreground num">
							{bio.length} / {BIO_MAX}
						</p>
						{#if fieldErrors.bio}<p class="text-sm text-destructive">{fieldErrors.bio}</p>{/if}
					</div>

					{#each SOCIALS as s (s.key)}
						<div>
							<label for={s.key} class="font-bold">{s.label}</label>
							<input
								id={s.key}
								name={s.key}
								value={values[s.key]}
								placeholder={s.placeholder}
								autocomplete="off"
								autocapitalize="off"
								spellcheck="false"
								aria-invalid={!!fieldErrors[s.key]}
								aria-describedby={fieldErrors[s.key] ? `${s.key}-error` : undefined}
								class={[field, 'mt-2 min-h-11']}
							/>
							{#if fieldErrors[s.key]}
								<p id="{s.key}-error" class="mt-1 text-sm text-destructive">
									{fieldErrors[s.key]}
								</p>
							{/if}
						</div>
					{/each}
					<p class="-mt-2 text-sm text-muted-foreground">
						A handle or a link to your page both work.
					</p>

					<label class="flex cursor-pointer items-start gap-4">
						<input
							type="checkbox"
							name="show_steam"
							checked={values.showSteam}
							class="peer sr-only"
						/>
						<span
							aria-hidden="true"
							class="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-secondary transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
						></span>
						<span>
							<strong class="block">Show my Steam profile</strong>
							<span class="text-sm text-muted-foreground">
								Links to the Steam account linked above.
							</span>
						</span>
					</label>

					<fieldset class="grid gap-5 border-t pt-6">
						<legend class="float-left mb-1 w-full">
							<span class="block font-bold">Your hardware</span>
							<span class="text-sm text-muted-foreground">
								Shown folded away on your driver page. Fill in what you like, leave the rest empty.
							</span>
						</legend>
						{#each HARDWARE_GROUPS as group (group)}
							<div>
								<h3 class="eyebrow text-muted-foreground">{group}</h3>
								<div class="mt-3 grid gap-4 sm:grid-cols-2">
									{#each HARDWARE.filter((f) => f.group === group) as f (f.key)}
										{@const name = `hw_${f.key}`}
										<div>
											<label for={name} class="text-sm font-semibold">{f.label}</label>
											<input
												id={name}
												{name}
												value={values.hardware[f.key] ?? ''}
												placeholder={f.placeholder}
												maxlength={HARDWARE_MAX}
												autocomplete="off"
												aria-invalid={!!fieldErrors[name]}
												aria-describedby={fieldErrors[name] ? `${name}-error` : undefined}
												class={[field, 'mt-1.5 min-h-11']}
											/>
											{#if fieldErrors[name]}
												<p id="{name}-error" class="mt-1 text-sm text-destructive">
													{fieldErrors[name]}
												</p>
											{/if}
										</div>
									{/each}
								</div>
							</div>
						{/each}
					</fieldset>

					<div class="flex flex-wrap items-center gap-4">
						<button
							data-umami-event="profile-save"
							class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
							disabled={saving}
						>
							{saving ? 'Saving…' : 'Save profile'}
						</button>
						{#if form && 'saved' in form && form.saved}
							<p role="status" class="flex items-center gap-2 text-primary">
								<CircleCheckIcon class="size-5" />Saved
							</p>
						{:else if form && 'error' in form && form.error}
							<p role="alert" class="flex items-center gap-2 text-destructive">
								<CircleAlertIcon class="size-5 shrink-0" />{form.error}
							</p>
						{:else if Object.keys(fieldErrors).length}
							<p role="alert" class="flex items-center gap-2 text-destructive">
								<CircleAlertIcon class="size-5 shrink-0" />Check the fields marked above.
							</p>
						{/if}
					</div>
				</form>
			</section>
		{:else if !data.steam}
			<section aria-labelledby="profile" class="mt-4 rounded-lg border bg-card p-6">
				<h2 id="profile" class="eyebrow text-muted-foreground">Public profile</h2>
				<p class="mt-4 text-muted-foreground">
					Link Steam first. Then you can add a few words about yourself and your YouTube, Twitch,
					Bluesky and Steam to your driver page.
				</p>
			</section>
		{/if}

		{#if data.steam && data.trophies.length}
			<section aria-labelledby="trophy-case" class="mt-4 rounded-lg border bg-card p-6">
				<h2 id="trophy-case" class="eyebrow text-muted-foreground">Trophy case</h2>
				<p class="mt-4 text-sm text-muted-foreground">
					Pick up to {SHOWCASE_TROPHIES} trophies to show at the top of your driver page, in this order.
					The others are shown below them. Pick none and your best are shown.
				</p>
				<form
					method="POST"
					action="?/trophies"
					class="mt-5"
					use:enhance={() => {
						savingTrophies = true;
						return async ({ update }) => {
							await update({ reset: false });
							savingTrophies = false;
						};
					}}
				>
					<!-- The order they were picked in; the ticked boxes say which. -->
					{#each picked as id (id)}<input type="hidden" name="order" value={id} />{/each}
					<ul class="divide-y rounded-md border">
						{#each trophyList as t (t.id)}
							{@const on = picked.includes(t.id)}
							<li>
								<label
									class={[
										'flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2',
										!on && full && 'cursor-not-allowed opacity-50'
									]}
								>
									<input
										type="checkbox"
										name="trophy"
										value={t.id}
										checked={on}
										disabled={!on && full}
										onchange={(e) => toggle(t.id, e.currentTarget.checked)}
										class="size-5 shrink-0 accent-primary"
									/>
									<span class="w-8 shrink-0 font-bold num">{positionLabel(t.position)}</span>
									<span class="min-w-0 flex-1">
										<span class="block leading-tight font-semibold">{t.championship.name}</span>
										{#if t.championship.endDate}
											<span class="text-sm text-muted-foreground">
												{t.championship.endDate.slice(0, 4)}
											</span>
										{/if}
									</span>
									{#if on}
										<span class="text-sm text-muted-foreground num">
											#{picked.indexOf(t.id) + 1}
										</span>
									{/if}
								</label>
							</li>
						{/each}
					</ul>
					<div class="mt-5 flex flex-wrap items-center gap-4">
						<button
							data-umami-event="trophies-save"
							class={[button, 'bg-primary text-primary-foreground hover:bg-primary/90']}
							disabled={savingTrophies}
						>
							{savingTrophies ? 'Saving…' : 'Save trophy case'}
						</button>
						<span class="text-sm text-muted-foreground num">
							{picked.length} of {SHOWCASE_TROPHIES} picked
						</span>
						{#if form && 'trophiesSaved' in form}
							<p role="status" class="flex items-center gap-2 text-primary">
								<CircleCheckIcon class="size-5" />Saved
							</p>
						{:else if form && 'trophiesError' in form}
							<p role="alert" class="flex items-center gap-2 text-destructive">
								<CircleAlertIcon class="size-5 shrink-0" />{form.trophiesError}
							</p>
						{/if}
					</div>
				</form>
			</section>
		{/if}
	{/if}
</div>
