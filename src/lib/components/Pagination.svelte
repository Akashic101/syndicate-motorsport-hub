<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { Button } from '#lib/components/ui/button/index.ts';

	let {
		page,
		pageSize,
		total,
		href
	}: {
		page: number;
		pageSize: number;
		total: number;
		/** Link to a page number (keeps the current filters). */
		href: (page: number) => ResolvedPathname;
	} = $props();

	const pages = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const fmt = (n: number) => n.toLocaleString('en-GB');
</script>

{#if pages > 1}
	<nav
		class="mt-4 flex items-center justify-between text-sm text-muted-foreground"
		aria-label="Pagination"
	>
		<span class="num">
			{fmt((page - 1) * pageSize + 1)}–{fmt(Math.min(page * pageSize, total))} of {fmt(total)}
		</span>
		<div class="flex items-center gap-2">
			<span class="mr-2 hidden num sm:inline">Page {page} of {pages}</span>
			<Button
				data-umami-event="pagination"
				data-umami-event-direction="previous"
				variant="outline"
				size="sm"
				href={page > 1 ? href(page - 1) : undefined}
				disabled={page <= 1}
			>
				<ChevronLeftIcon />Previous
			</Button>
			<Button
				data-umami-event="pagination"
				data-umami-event-direction="next"
				variant="outline"
				size="sm"
				href={page < pages ? href(page + 1) : undefined}
				disabled={page >= pages}
			>
				Next<ChevronRightIcon />
			</Button>
		</div>
	</nav>
{/if}
