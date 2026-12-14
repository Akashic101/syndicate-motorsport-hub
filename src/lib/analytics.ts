// Umami analytics (script in src/app.html). Clicks are counted with data-umami-event
// attributes on the element; track() is for things that happen in code (a pick, a copy, a
// keyboard shortcut). Umami only counts on the live domain, so this is a no-op elsewhere.

type EventData = Record<string, string | number | boolean>;

declare global {
	interface Window {
		umami?: { track: (event: string, data?: EventData) => void };
	}
}

/** Counts a custom event in Umami. Never throws: analytics must not break the site. */
export function track(event: string, data?: EventData): void {
	try {
		if (typeof window !== 'undefined') window.umami?.track(event, data);
	} catch {
		// Blocked or not loaded yet: nothing to do.
	}
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Counts a search once the visitor stops typing (one event per search, not per key).
 * What was typed isn't sent, only where and whether it found anything. `results` is read
 * when the event is sent, so it sees the list for the final query.
 */
export function trackSearch(place: string, results: () => number, delay = 1500): void {
	clearTimeout(timers.get(place));
	timers.set(
		place,
		setTimeout(() => {
			timers.delete(place);
			track('search', { place, found: results() > 0 });
		}, delay)
	);
}

/**
 * Counts a filter change. Put it on the element around the filters: `onchange` bubbles up
 * from every select and checkbox, named by its aria-label (or name). Text fields are skipped
 * (trackSearch counts those).
 */
export function trackFilter(place: string, e: Event): void {
	const el = e.target;
	if (el instanceof HTMLSelectElement)
		track('filter', { place, filter: label(el), value: el.value || 'all' });
	else if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio'))
		track('filter', {
			place,
			filter: label(el),
			value: el.type === 'radio' ? el.value : el.checked
		});
	else if (el instanceof HTMLInputElement && el.type === 'number')
		track('filter', { place, filter: label(el), value: el.value ? 'set' : 'cleared' });
}

function label(el: HTMLElement): string {
	return el.getAttribute('aria-label') ?? el.getAttribute('name') ?? el.id ?? 'filter';
}
