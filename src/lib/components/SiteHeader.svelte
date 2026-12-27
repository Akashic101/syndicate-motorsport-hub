<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import MenuIcon from '@lucide/svelte/icons/menu';
	import XIcon from '@lucide/svelte/icons/x';
	import logo from '#lib/assets/syndicate-logo.svg';
	import AccountMenu from '#lib/components/AccountMenu.svelte';
	import {
		carsHref,
		compareHref,
		driversHref,
		eventsHref,
		resultsHref,
		serversHref,
		supportHref,
		trackOfTheDayHref,
		tracksHref
	} from '#lib/links.ts';
	import { site } from '#lib/site.ts';

	/** overlay: transparent, on top of the home page hero. */
	let { overlay = false }: { overlay?: boolean } = $props();

	type Item = { href: ResolvedPathname; label: string };
	type Group = { label: string; items: Item[] };

	// A group with one item is shown as a plain link.
	const groups: Group[] = [
		{
			label: 'Racing',
			items: [
				{ href: resultsHref(), label: 'Results' },
				{ href: tracksHref(), label: 'Tracks' },
				{ href: carsHref(), label: 'Cars' },
				{ href: serversHref(), label: 'Servers' }
			]
		},
		{ label: 'Events', items: [{ href: eventsHref(), label: 'Events & leagues' }] },
		{
			label: 'Community',
			items: [
				{ href: driversHref(), label: 'Drivers' },
				{ href: compareHref(), label: 'Compare drivers' },
				{ href: trackOfTheDayHref(), label: 'Track of the Day' }
			]
		},
		{ label: 'Support', items: [{ href: supportHref(), label: 'Support us' }] }
	];

	let open = $state<string | null>(null);
	let mobileOpen = $state(false);

	afterNavigate(() => {
		open = null;
		mobileOpen = false;
	});

	function isActive(href: string) {
		return page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	}

	function closeOnOutside(node: HTMLElement) {
		const onPointer = (e: PointerEvent) => {
			if (!node.contains(e.target as Node)) open = null;
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && open) {
				const id = open;
				open = null;
				node.querySelector<HTMLButtonElement>(`[data-group="${id}"]`)?.focus();
			}
		};
		document.addEventListener('pointerdown', onPointer);
		document.addEventListener('keydown', onKey);
		return {
			destroy() {
				document.removeEventListener('pointerdown', onPointer);
				document.removeEventListener('keydown', onKey);
			}
		};
	}
</script>

<header
	class={[
		'z-30 w-full',
		overlay ? 'absolute inset-x-0 top-0' : 'sticky top-0 border-b bg-background/90 backdrop-blur-md'
	]}
>
	<nav
		aria-label="Main"
		class="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3 sm:px-8"
		use:closeOnOutside
	>
		<a href={resolve('/')} class="flex shrink-0 items-center gap-3" aria-label="{site.name} home">
			<img src={logo} alt="" class="size-10 sm:size-12" width="48" height="48" />
			<span class="display text-[15px] leading-tight sm:text-[17px]">
				Syndicate<br /><span class="text-primary">Motorsport</span>
			</span>
		</a>

		<ul class="ml-4 hidden flex-1 items-center gap-1 lg:flex">
			{#each groups as g (g.label)}
				<li class="relative">
					{#if g.items.length === 1}
						{@const item = g.items[0]}
						<a
							href={item.href}
							class={[
								'inline-flex min-h-11 items-center rounded-md px-3 font-bold',
								isActive(item.href) ? 'text-primary' : 'hover:text-primary'
							]}
							aria-current={isActive(item.href) ? 'page' : undefined}
						>
							{item.label}
						</a>
					{:else}
						{@const current = g.items.some((i) => isActive(i.href))}
						<button
							data-umami-event="nav-menu-toggle"
							data-umami-event-menu={g.label}
							type="button"
							data-group={g.label}
							class={[
								'inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 font-bold',
								current ? 'text-primary' : 'hover:text-primary'
							]}
							aria-expanded={open === g.label}
							aria-controls="nav-{g.label}"
							onclick={() => (open = open === g.label ? null : g.label)}
						>
							{g.label}<ChevronDownIcon
								class={['size-3.5 transition-transform', open === g.label && 'rotate-180']}
							/>
						</button>
						<ul
							id="nav-{g.label}"
							hidden={open !== g.label}
							class="absolute top-full left-0 mt-1 min-w-48 rounded-lg border bg-popover p-1.5 shadow-xl"
						>
							{#each g.items as item (item.href)}
								<li>
									<a
										href={item.href}
										class={[
											'flex min-h-10 items-center rounded-md px-3 font-semibold hover:bg-secondary',
											isActive(item.href) && 'text-primary'
										]}
										aria-current={isActive(item.href) ? 'page' : undefined}
									>
										{item.label}
									</a>
								</li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>

		<a
			data-umami-event="join-discord"
			data-umami-event-place="header"
			href={site.discordInvite}
			rel="external noopener"
			class="ml-auto hidden min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90 sm:inline-flex lg:ml-0"
		>
			Join the Grid
		</a>

		<div class="ml-auto sm:ml-0"><AccountMenu /></div>

		<button
			data-umami-event="mobile-menu-toggle"
			type="button"
			class="-ml-4 grid size-11 place-items-center rounded-md hover:bg-secondary sm:-ml-2 lg:hidden"
			aria-expanded={mobileOpen}
			aria-controls="nav-mobile"
			aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
			onclick={() => (mobileOpen = !mobileOpen)}
		>
			{#if mobileOpen}<XIcon class="size-5" />{:else}<MenuIcon class="size-5" />{/if}
		</button>
	</nav>

	<div
		id="nav-mobile"
		hidden={!mobileOpen}
		class="border-t bg-background/95 px-4 pb-6 backdrop-blur-md sm:px-8 lg:hidden"
	>
		{#each groups as g (g.label)}
			<p class="mt-5 mb-1 eyebrow text-muted-foreground">{g.label}</p>
			<ul>
				{#each g.items as item (item.href)}
					<li>
						<a
							href={item.href}
							class={[
								'flex min-h-11 items-center text-lg font-semibold',
								isActive(item.href) && 'text-primary'
							]}
							aria-current={isActive(item.href) ? 'page' : undefined}
						>
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		{/each}
		<a
			data-umami-event="join-discord"
			data-umami-event-place="mobile-menu"
			href={site.discordInvite}
			rel="external noopener"
			class="mt-6 inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground sm:hidden"
		>
			Join the Grid
		</a>
	</div>
</header>
