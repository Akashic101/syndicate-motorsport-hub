/**
 * Wrapped: the yearly story cards made by wrapped/ and uploaded to the private "wrapped"
 * storage bucket (see wrapped/upload.ts and the 20261210190000_wrapped_private migration).
 */

/** The Wrapped the site shows. Change once the next year's cards are uploaded. */
export const WRAPPED_YEAR = 2026;

/** The home page shows its Wrapped banner until this day (UTC, inclusive). */
export const WRAPPED_BANNER_UNTIL = '2027-01-31';

export const WRAPPED_BUCKET = 'wrapped';

/** The share picture (1200×630), used as the link preview; the rest are story cards. */
export const SHARE_FILE = 'share.webp';

export type WrappedFile = { name: string; width: number; height: number };
export type WrappedManifest = { year: number; guid: string; version: string; files: WrappedFile[] };

const FILE_NAME = /^[a-z0-9][a-z0-9-]*\.webp$/;

/** True for a file name a Wrapped folder can hold (no paths, only .webp). */
export function isWrappedFile(name: string): boolean {
	return FILE_NAME.test(name);
}

/** Reads manifest.json; null when it isn't one. Only the fields the site needs are kept. */
export function parseManifest(value: unknown): WrappedManifest | null {
	if (!value || typeof value !== 'object') return null;
	const m = value as Record<string, unknown>;
	if (typeof m.year !== 'number' || typeof m.guid !== 'string' || !Array.isArray(m.files))
		return null;
	const files = m.files.flatMap((f: unknown): WrappedFile[] => {
		if (!f || typeof f !== 'object') return [];
		const { name, width, height } = f as Record<string, unknown>;
		return typeof name === 'string' &&
			isWrappedFile(name) &&
			typeof width === 'number' &&
			typeof height === 'number'
			? [{ name, width, height }]
			: [];
	});
	return {
		year: m.year,
		guid: m.guid,
		version: typeof m.version === 'string' ? m.version : '',
		files
	};
}

/** The story cards in order, without the share picture. */
export function storyCards(manifest: WrappedManifest): WrappedFile[] {
	return manifest.files
		.filter((f) => f.name !== SHARE_FILE)
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** "06-level-up.webp" → "Level up". */
export function cardLabel(name: string): string {
	const words = name
		.replace(/\.webp$/, '')
		.replace(/^\d+-/, '')
		.replace(/-/g, ' ')
		.trim();
	if (words === 'xp') return 'XP';
	return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
}

/** File name for a download: "syndicate-wrapped-2026-06-level-up.webp". */
export function downloadName(year: number, name: string): string {
	return `syndicate-wrapped-${year}-${name}`;
}

/** Whether the home page shows the Wrapped banner on this day. */
export function wrappedBannerOn(now: Date = new Date()): boolean {
	return now.toISOString().slice(0, 10) <= WRAPPED_BANNER_UNTIL;
}
