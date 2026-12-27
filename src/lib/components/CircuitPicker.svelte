<script lang="ts">
	import { searchCircuits, type CircuitOption } from '#lib/track-game.ts';

	/** A text field that suggests circuits while typing (combobox). `picked` is the chosen one. */
	let {
		options,
		picked = $bindable(null),
		id,
		disabled = false
	}: {
		options: CircuitOption[];
		picked?: CircuitOption | null;
		id: string;
		disabled?: boolean;
	} = $props();

	let typed = $state('');
	let open = $state(false);
	let active = $state(0);

	// Clearing `picked` from outside (after a guess) empties the field.
	const value = $derived(picked ? picked.name : typed);
	const matches = $derived(searchCircuits(options, typed));
	const shown = $derived(open && !picked && typed.trim() !== '');
	const listId = $derived(`${id}-list`);

	function choose(o: CircuitOption) {
		picked = o;
		typed = '';
		open = false;
	}

	function onkeydown(e: KeyboardEvent) {
		if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && matches.length) {
			e.preventDefault();
			if (!shown) {
				open = true;
				active = 0;
				return;
			}
			const step = e.key === 'ArrowDown' ? 1 : -1;
			active = (active + step + matches.length) % matches.length;
		} else if (e.key === 'Enter' && shown && matches[active]) {
			// Picks the highlighted circuit; Enter again sends the guess.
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
		{id}
		{value}
		{disabled}
		type="text"
		role="combobox"
		aria-autocomplete="list"
		aria-expanded={shown}
		aria-controls={listId}
		aria-activedescendant={shown && matches[active] ? `${id}-opt-${active}` : undefined}
		autocomplete="off"
		autocapitalize="off"
		spellcheck="false"
		placeholder="Type a circuit or country"
		class="h-12 w-full rounded-md border border-input bg-background px-3 text-lg outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
		oninput={(e) => {
			typed = e.currentTarget.value;
			picked = null;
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
			aria-label="Circuits"
			class="absolute top-full right-0 left-0 z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border bg-popover p-1 shadow-xl"
		>
			{#each matches as o, i (o.id)}
				<li
					id="{id}-opt-{i}"
					role="option"
					aria-selected={i === active}
					class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 aria-selected:bg-secondary"
					onpointerdown={(e) => {
						// Keep focus in the field, so blur doesn't close the list before the click.
						e.preventDefault();
						choose(o);
					}}
					onpointermove={() => (active = i)}
				>
					<span class="min-w-0 flex-1 truncate font-semibold">{o.name}</span>
					<span class="shrink-0 text-sm text-muted-foreground">{o.country}</span>
				</li>
			{:else}
				<li role="presentation" class="px-3 py-2.5 text-muted-foreground">
					No circuit matches “{typed.trim()}”
				</li>
			{/each}
		</ul>
	{/if}
</div>
