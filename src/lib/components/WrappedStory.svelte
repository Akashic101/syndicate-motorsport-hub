<script lang="ts">
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import { track } from '#lib/analytics.ts';

	type Card = {
		name: string;
		label: string;
		src: string;
		width: number;
		height: number;
		/** A link that downloads the card; none for visitors on a shared page. */
		download?: string;
		/** File name for a download link on this site (the browser names the file). */
		downloadName?: string;
	};

	/** onprogress: called with the card number (1-based) each time a card further on is reached. */
	let {
		cards,
		title,
		onprogress
	}: { cards: Card[]; title: string; onprogress?: (card: number) => void } = $props();

	let scroller = $state<HTMLElement>();
	let current = $state(0);

	// The card nearest the middle of the strip is the current one.
	$effect(() => {
		if (!scroller) return;
		const items = [...scroller.querySelectorAll<HTMLElement>('[data-card]')];
		const seen: number[] = [];
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) seen[items.indexOf(e.target as HTMLElement)] = e.intersectionRatio;
				let best = -1;
				let ratio = 0;
				items.forEach((_, i) => {
					const r = seen[i] ?? 0;
					if (r > ratio) [best, ratio] = [i, r];
				});
				if (best >= 0) current = best;
			},
			{ root: scroller, threshold: [0, 0.25, 0.5, 0.75, 1] }
		);
		items.forEach((el) => io.observe(el));
		return () => io.disconnect();
	});

	let furthest = 0;
	$effect(() => {
		const n = current + 1;
		if (n > furthest) {
			furthest = n;
			onprogress?.(n);
		}
	});

	function go(i: number) {
		const el = scroller?.querySelectorAll<HTMLElement>('[data-card]')[i];
		if (!el) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'ArrowRight') go(Math.min(current + 1, cards.length - 1));
		else if (e.key === 'ArrowLeft') go(Math.max(current - 1, 0));
		else return;
		e.preventDefault();
		track('wrapped-card-nav', {
			direction: e.key === 'ArrowRight' ? 'next' : 'previous',
			via: 'keyboard'
		});
	}

	const card = $derived(cards[current]);
	const nav =
		'grid size-11 place-items-center rounded-full border bg-card hover:border-primary disabled:opacity-40 disabled:hover:border-border';
</script>

<section aria-roledescription="carousel" aria-label={title}>
	<!-- The strip scrolls with the arrow keys. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
	<ol
		bind:this={scroller}
		tabindex="0"
		onkeydown={onKey}
		aria-label="{cards.length} cards; use the arrow keys to move between them"
		class="story -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto py-2 outline-none focus-visible:ring-2 focus-visible:ring-primary sm:mx-0 sm:rounded-xl"
	>
		{#each cards as c, i (c.name)}
			<li
				data-card
				aria-roledescription="slide"
				aria-label="{i + 1} of {cards.length}: {c.label}"
				class="w-(--story-card) shrink-0 snap-center"
			>
				<img
					src={c.src}
					alt="{c.label} card"
					width={c.width}
					height={c.height}
					loading={i < 2 ? 'eager' : 'lazy'}
					class={[
						'aspect-[9/16] w-full rounded-xl bg-card object-cover shadow-xl transition-[filter,scale,opacity] duration-300',
						i !== current && 'scale-95 opacity-60 brightness-[0.2]'
					]}
				/>
			</li>
		{/each}
	</ol>

	<div class="mt-5 flex items-center justify-center gap-4">
		<button
			data-umami-event="wrapped-card-nav"
			data-umami-event-direction="previous"
			type="button"
			class={nav}
			aria-label="Previous card"
			disabled={current === 0}
			onclick={() => go(current - 1)}
		>
			<ChevronLeftIcon class="size-5" />
		</button>
		<p class="min-w-32 text-center" aria-live="polite">
			<strong>{card?.label}</strong>
			<span class="block text-sm text-muted-foreground num">{current + 1} / {cards.length}</span>
		</p>
		<button
			data-umami-event="wrapped-card-nav"
			data-umami-event-direction="next"
			type="button"
			class={nav}
			aria-label="Next card"
			disabled={current === cards.length - 1}
			onclick={() => go(current + 1)}
		>
			<ChevronRightIcon class="size-5" />
		</button>
	</div>

	{#if card?.download}
		<p class="mt-4 text-center">
			<a
				data-umami-event="wrapped-card-download"
				data-umami-event-card={card.label}
				href={card.download}
				rel="external"
				download={card.downloadName}
				class="inline-flex min-h-11 items-center gap-2 rounded-md border border-input px-5 font-bold hover:border-primary"
			>
				<DownloadIcon class="size-4" />Download this card
			</a>
		</p>
	{/if}
</section>

<style>
	.story {
		/* Card width; the side padding is half the leftover space, so the first and last cards
		   can scroll to the middle too. */
		--story-card: min(22rem, 78vw);
		padding-inline: calc((100% - var(--story-card)) / 2);
		scrollbar-width: none;
	}
	/* On phones the strip reaches past the page margin (-mx-4), but % padding is measured on
	   the parent, so add those 2rem back. */
	@media (width < 40rem) {
		.story {
			padding-inline: calc((100% + 2rem - var(--story-card)) / 2);
		}
	}
	.story::-webkit-scrollbar {
		display: none;
	}
</style>
