<script lang="ts">
	import { track } from '#lib/analytics.ts';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Flag from '#lib/components/Flag.svelte';
	import { searchDrivers, type PickableDriver } from '#lib/driver-search.ts';
	import { number } from '#lib/format.ts';

	/**
	 * A text field that suggests drivers while typing (combobox). `value` is the typed text;
	 * picking a driver fills in their name and calls `onpick`. Without JavaScript it is a
	 * plain text field, so forms still send the typed name.
	 */
	let {
		drivers,
		value = $bindable(''),
		onpick,
		id,
		class: className = '',
		...rest
	}: {
		drivers: PickableDriver[];
		value?: string;
		onpick?: (driver: PickableDriver) => void;
		id: string;
		class?: string;
	} & Omit<HTMLInputAttributes, 'value' | 'id' | 'class' | 'list' | 'role'> = $props();

	let open = $state(false);
	let active = $state(0);

	const matches = $derived(searchDrivers(drivers, value));
	// Once a driver is picked the list would only repeat the field's text.
	const picked = $derived(matches.length === 1 && matches[0].name === value);
	const shown = $derived(open && value.trim() !== '' && !picked);
	const listId = $derived(`${id}-list`);

	function choose(d: PickableDriver) {
		value = d.name;
		open = false;
		track('driver-pick', { place: id });
		onpick?.(d);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (!matches.length) return;
			e.preventDefault();
			if (!shown) {
				open = true;
				active = 0;
				return;
			}
			const step = e.key === 'ArrowDown' ? 1 : -1;
			active = (active + step + matches.length) % matches.length;
		} else if (e.key === 'Enter' && shown && matches[active]) {
			// Picks the highlighted driver instead of submitting with half a name.
			e.preventDefault();
			choose(matches[active]);
		} else if (e.key === 'Escape' && shown) {
			e.preventDefault();
			open = false;
		}
	}
</script>

<div class="relative">
	<input
		{...rest}
		{id}
		bind:value
		role="combobox"
		aria-autocomplete="list"
		aria-expanded={shown}
		aria-controls={listId}
		aria-activedescendant={shown && matches[active] ? `${id}-opt-${active}` : undefined}
		autocomplete="off"
		autocapitalize="off"
		spellcheck="false"
		class={className}
		oninput={() => {
			open = true;
			active = 0;
		}}
		onfocus={() => (open = true)}
		onblur={() => (open = false)}
		{onkeydown}
	/>
	{#if shown}
		<ul
			id={listId}
			role="listbox"
			aria-label="Drivers"
			class="absolute top-full right-0 left-0 z-40 mt-1 max-h-80 overflow-y-auto rounded-lg border bg-popover p-1 shadow-xl"
		>
			{#each matches as d, i (d.guid)}
				<li
					id="{id}-opt-{i}"
					role="option"
					aria-selected={i === active}
					class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 aria-selected:bg-secondary"
					onpointerdown={(e) => {
						// Keep focus in the field, so blur doesn't close the list before the click.
						e.preventDefault();
						choose(d);
					}}
					onpointermove={() => (active = i)}
				>
					<span class="w-6 shrink-0"><Flag code={d.nation} class="h-[1em]" /></span>
					<span class="min-w-0 flex-1 truncate font-semibold">{d.name}</span>
					{#if d.races != null}
						<span class="shrink-0 text-sm text-muted-foreground num">
							{number(d.races)}
							{d.races === 1 ? 'race' : 'races'}
						</span>
					{/if}
				</li>
			{:else}
				<li role="presentation" class="px-3 py-2.5 text-muted-foreground">
					No driver matches “{value.trim()}”
				</li>
			{/each}
		</ul>
	{/if}
</div>
