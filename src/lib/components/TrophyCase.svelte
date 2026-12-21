<script lang="ts" module>
	import type { ResolvedPathname } from '$app/types';

	export interface TrophyItem {
		key: string | number;
		modelUrl: string;
		position: number;
		/** Says what it is: "P1 trophy, 1972 World Touring Car Championship". */
		label: string;
		title: string;
		subtitle?: string;
		links?: { href: ResolvedPathname; label: string }[];
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import XIcon from '@lucide/svelte/icons/x';
	import { loadModelViewer } from '#lib/model-viewer.ts';
	import { positionLabel } from '#lib/trophies.ts';

	let {
		trophies,
		size = 'md',
		label
	}: { trophies: TrophyItem[]; size?: 'md' | 'sm'; label: string } = $props();

	const uid = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let open = $state<TrophyItem | null>(null);

	onMount(() => {
		loadModelViewer().catch(() => undefined);
	});

	function show(t: TrophyItem) {
		open = t;
		dialog?.showModal();
	}

	const medal: Record<number, string> = {
		1: 'bg-[#d4af37] text-black',
		2: 'bg-[#c0c0c0] text-black',
		3: 'bg-[#cd7f32] text-black'
	};
</script>

<ul
	aria-label={label}
	class={[
		'grid gap-3',
		size === 'md'
			? 'grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]'
			: 'grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]'
	]}
>
	{#each trophies as t (t.key)}
		<li>
			<button
				type="button"
				data-umami-event="trophy-open"
				onclick={() => show(t)}
				aria-label="View the {t.label} in 3D"
				class="group flex w-full flex-col items-center rounded-lg border bg-gradient-to-b from-secondary/60 to-card p-2 text-center transition-colors hover:border-primary focus-visible:border-primary"
			>
				<span class="relative block aspect-square w-full">
					<model-viewer
						src={t.modelUrl}
						alt=""
						loading="lazy"
						interaction-prompt="none"
						disable-zoom
						camera-orbit="25deg 80deg auto"
						shadow-intensity="1"
						tone-mapping="neutral"
						class="pointer-events-none block size-full"
						style="--poster-color: transparent; --progress-bar-color: transparent"
					></model-viewer>
					<span
						class={[
							'absolute top-0 left-0 rounded px-1.5 py-0.5 text-xs font-bold',
							medal[t.position]
						]}
					>
						{positionLabel(t.position)}
					</span>
				</span>
				<strong class="mt-1 block text-[13px] leading-tight group-hover:text-primary">
					{t.title}
				</strong>
				{#if t.subtitle}
					<span class="mt-0.5 block text-xs text-muted-foreground">{t.subtitle}</span>
				{/if}
			</button>
		</li>
	{/each}
</ul>

<!-- One viewer for the whole case: drag to spin, scroll or pinch to zoom. -->
<dialog
	bind:this={dialog}
	onclose={() => (open = null)}
	onclick={(e) => e.target === dialog && dialog?.close()}
	aria-labelledby="{uid}-title"
	class="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-xl border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/75"
>
	{#if open}
		<div class="flex items-start justify-between gap-4 border-b px-5 py-4">
			<div class="min-w-0">
				<h2 id="{uid}-title" class="text-lg leading-tight font-bold">
					<span class={['mr-1.5 rounded px-1.5 py-0.5 align-[2px] text-xs', medal[open.position]]}>
						{positionLabel(open.position)}
					</span>{open.title}
				</h2>
				{#if open.subtitle}<p class="mt-1 text-sm text-muted-foreground">{open.subtitle}</p>{/if}
			</div>
			<button
				type="button"
				onclick={() => dialog?.close()}
				aria-label="Close"
				class="-m-2 grid size-11 shrink-0 place-items-center rounded-md hover:bg-secondary"
			>
				<XIcon class="size-5" />
			</button>
		</div>
		<model-viewer
			src={open.modelUrl}
			alt={open.label}
			camera-controls
			auto-rotate
			auto-rotate-delay="1500"
			rotation-per-second="20deg"
			touch-action="none"
			interaction-prompt="none"
			min-camera-orbit="auto 0deg auto"
			max-camera-orbit="auto 180deg auto"
			camera-orbit="25deg 80deg auto"
			shadow-intensity="1"
			tone-mapping="neutral"
			class="block h-[min(70vh,36rem)] w-full bg-gradient-to-b from-secondary/40 to-card"
		></model-viewer>
		<div
			class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t px-5 py-3 text-sm"
		>
			<p class="text-muted-foreground">Drag to spin it, scroll or pinch to zoom.</p>
			{#if open.links?.length}
				<p class="flex flex-wrap gap-x-4 gap-y-1">
					{#each open.links as l (l.href)}
						<a href={l.href} class="font-semibold link" onclick={() => dialog?.close()}>
							{l.label}
						</a>
					{/each}
				</p>
			{/if}
		</div>
	{/if}
</dialog>
