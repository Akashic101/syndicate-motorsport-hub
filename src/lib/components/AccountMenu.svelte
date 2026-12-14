<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import { settingsHref, adminHref, driverHref, wrappedHref } from '#lib/links.ts';
	import { WRAPPED_YEAR } from '#lib/wrapped.ts';
	import type { SessionInfo } from '#lib/session.ts';
	import { clientSession } from '#lib/session-client.ts';

	// Pages are cached as the same page for everyone, so who is signed in is asked for here.
	let info = $state<SessionInfo | null>(null);
	let open = $state(false);
	let root = $state<HTMLElement>();

	onMount(() => {
		void clientSession().then((v) => (info = v));
	});

	afterNavigate(() => (open = false));

	function onPointer(e: PointerEvent) {
		if (open && root && !root.contains(e.target as Node)) open = false;
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && open) {
			open = false;
			root?.querySelector<HTMLButtonElement>('button[aria-controls]')?.focus();
		}
	}

	const next = $derived(page.url.pathname + page.url.search);
	const initial = $derived(info?.signedIn ? info.name.trim().charAt(0).toUpperCase() : '');
</script>

<svelte:document onpointerdown={onPointer} onkeydown={onKey} />

<div bind:this={root} class="relative">
	{#if info === null}
		<span class="block size-11" aria-hidden="true"></span>
	{:else if !info.signedIn}
		<form method="POST" action={resolve('/auth/discord')}>
			<input type="hidden" name="next" value={next} />
			<button
				data-umami-event="sign-in"
				data-umami-event-place="header"
				class="inline-flex min-h-11 items-center rounded-md px-3 font-bold hover:text-primary"
			>
				Sign in
			</button>
		</form>
	{:else}
		<button
			data-umami-event="account-menu-toggle"
			type="button"
			class="grid size-11 place-items-center rounded-full hover:ring-2 hover:ring-primary"
			aria-expanded={open}
			aria-controls="account-menu"
			aria-label="Account: {info.name}"
			onclick={() => (open = !open)}
		>
			{#if info.avatarUrl}
				<img src={info.avatarUrl} alt="" class="size-9 rounded-full" width="36" height="36" />
			{:else}
				<span class="grid size-9 place-items-center rounded-full bg-secondary font-bold">
					{initial}
				</span>
			{/if}
		</button>
		<div
			id="account-menu"
			hidden={!open}
			class="absolute top-full right-0 z-40 mt-1 w-60 rounded-lg border bg-popover p-1.5 shadow-xl"
		>
			<div class="mb-1.5 border-b px-3 pt-2 pb-2.5">
				<p class="text-xs text-muted-foreground">Signed in as</p>
				<p class="truncate font-bold">{info.name}</p>
			</div>
			<ul>
				{#if info.steamGuid}
					<li>
						<a
							data-umami-event="account-menu-link"
							data-umami-event-target="profile"
							href={driverHref(info.steamGuid)}
							class="flex min-h-10 items-center rounded-md px-3 font-semibold hover:bg-secondary"
						>
							My profile
						</a>
					</li>
					<li>
						<a
							data-umami-event="account-menu-link"
							data-umami-event-target="wrapped"
							href={wrappedHref()}
							class="my-0.5 flex min-h-10 items-center gap-2 rounded-md bg-linear-to-r from-primary/20 to-primary/5 px-3 font-bold text-primary ring-1 ring-primary/40 hover:from-primary/30 hover:to-primary/10"
						>
							<SparklesIcon class="size-4" />Your Wrapped {WRAPPED_YEAR}
						</a>
					</li>
				{/if}
				<li>
					<a
						data-umami-event="account-menu-link"
						data-umami-event-target="settings"
						href={settingsHref()}
						class="flex min-h-10 items-center justify-between gap-2 rounded-md px-3 font-semibold hover:bg-secondary"
					>
						Settings
						{#if !info.steamGuid}
							<span class="text-xs font-bold text-primary">Link Steam</span>
						{/if}
					</a>
				</li>
				{#if info.mod}
					<li>
						<a
							data-umami-event="account-menu-link"
							data-umami-event-target="admin"
							href={adminHref()}
							class="flex min-h-10 items-center rounded-md px-3 font-semibold hover:bg-secondary"
						>
							Admin
						</a>
					</li>
				{/if}
				<li>
					<form method="POST" action={resolve('/auth/signout')}>
						<button
							data-umami-event="sign-out"
							data-umami-event-place="account-menu"
							class="flex min-h-10 w-full items-center rounded-md px-3 font-semibold hover:bg-secondary"
						>
							Sign out
						</button>
					</form>
				</li>
			</ul>
		</div>
	{/if}
</div>
