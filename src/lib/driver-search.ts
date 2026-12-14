/** Driver pickers: matching what someone has typed so far against driver names. */

export type PickableDriver = {
	guid: string;
	name: string;
	nation?: string | null;
	races?: number | null;
};

/** Lower case without accents, so "muller" finds "Müller". */
export function fold(s: string): string {
	return s
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim();
}

/**
 * Drivers whose name contains every typed word, best first: names that start with the
 * input, then names with a word that starts with it, then anything containing it. Ties go
 * to whoever has raced more. A Steam id finds its driver.
 */
export function searchDrivers<T extends PickableDriver>(
	drivers: T[],
	input: string,
	limit = 8
): T[] {
	const q = fold(input);
	if (!q) return [];
	if (/^7656119\d{10}$/.test(q)) return drivers.filter((d) => d.guid === q).slice(0, limit);
	const words = q.split(/\s+/);

	const scored: { d: T; score: number }[] = [];
	for (const d of drivers) {
		const name = fold(d.name);
		if (!words.every((w) => name.includes(w))) continue;
		const score =
			name === q
				? 0
				: name.startsWith(q)
					? 1
					: name.split(/[\s\-_.[\]()|]+/).some((part) => part.startsWith(words[0]))
						? 2
						: 3;
		scored.push({ d, score });
	}
	return scored
		.sort(
			(a, b) =>
				a.score - b.score || (b.d.races ?? 0) - (a.d.races ?? 0) || a.d.name.localeCompare(b.d.name)
		)
		.slice(0, limit)
		.map((s) => s.d);
}
