/**
 * Pure helpers for the catalogue scraper (content.ts): storage keys for images and saving
 * rows one at a time. Kept apart from content.ts, which connects to the database on import.
 */
import { createHash } from 'node:crypto';

/**
 * One path segment of a storage key: letters, digits, ".", "-" and "_" only, everything else
 * becomes "_". A segment of only dots ("." or "..") would be read as a relative path, so its
 * dots become "_" too. The empty name becomes "_" (the folder of a track without layouts).
 */
export function sanitiseKey(name: string): string {
	const k = name.replace(/[^A-Za-z0-9._-]+/g, '_') || '_';
	return /^\.+$/.test(k) ? k.replace(/\./g, '_') : k;
}

const hash = (name: string, length: number) =>
	createHash('sha256').update(name, 'utf8').digest('hex').slice(0, length);

/**
 * Storage keys for a set of names that share one folder (all car models, the skins of one car,
 * the layouts of one track …), so that different names never share a key.
 *
 * Keys stay exactly as before (sanitiseKey) for every name that maps to its key on its own:
 * already uploaded images and the URLs saved with the rows keep working. Only when several
 * names in the set sanitise to the same key ("a b", "a+b", "a_b") do the names that had to
 * be changed get a short hash of the raw name appended ("a_b-1f3a9c0e"); a name that already
 * is its own key ("a_b") keeps it.
 */
export function storageKeys(names: Iterable<string>): Map<string, string> {
	const groups = new Map<string, Set<string>>();
	for (const name of names) {
		const k = sanitiseKey(name);
		const group = groups.get(k);
		if (group) group.add(name);
		else groups.set(k, new Set([name]));
	}
	const out = new Map<string, string>();
	const taken = new Set(groups.keys());
	for (const [k, group] of groups) {
		if (group.size === 1) {
			out.set([...group][0]!, k);
			continue;
		}
		for (const name of group) {
			if (name === k) {
				out.set(name, k);
				continue;
			}
			// A longer hash in the (practically impossible) case that another name is this key.
			let candidate = `${k}-${hash(name, 8)}`;
			if (taken.has(candidate)) candidate = `${k}-${hash(name, 64)}`;
			taken.add(candidate);
			out.set(name, candidate);
		}
	}
	return out;
}

/** The key for `name` from `keys`, or its plain sanitised key when the set didn't list it. */
export function keyFor(keys: ReadonlyMap<string, string>, name: string): string {
	return keys.get(name) ?? sanitiseKey(name);
}

/**
 * Runs `save` for every row, one at a time. A row that fails is logged and counted, and the
 * rest are still saved, so one bad car or track doesn't stop the whole catalogue sync.
 */
export async function saveEach<T>(
	rows: readonly T[],
	save: (row: T) => Promise<unknown>,
	label: (row: T) => string,
	warn: (message: string) => void = console.warn
): Promise<{ saved: T[]; failed: number }> {
	const saved: T[] = [];
	let failed = 0;
	for (const row of rows) {
		try {
			await save(row);
			saved.push(row);
		} catch (err) {
			failed++;
			warn(`  saving ${label(row)} failed: ${err instanceof Error ? err.message : String(err)}`);
		}
	}
	return { saved, failed };
}
