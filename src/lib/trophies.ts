// Championship trophies: 3D models (GLB) for P1 to P3, uploaded on /admin/championships.
// Drivers placed 1st to 3rd in a finished championship hold its trophy. On their profile,
// up to five they picked come first (driver_settings.pinned_trophies); the rest follow.

export const TROPHY_POSITIONS = [1, 2, 3] as const;
export type TrophyPosition = (typeof TROPHY_POSITIONS)[number];

/** Trophies a driver can pick for the top of their profile. */
export const SHOWCASE_TROPHIES = 5;

export const TROPHY_MAX_BYTES = 20 * 1024 * 1024;
export const TROPHY_CONTENT_TYPE = 'model/gltf-binary';

/** A trophy as a driver holds it, with its championship. */
export interface Trophy {
	id: number;
	position: number;
	modelUrl: string;
	championship: { id: number; slug: string; name: string; endDate: string | null };
}

/** "P1", "P2", "P3". */
export function positionLabel(position: number): string {
	return `P${position}`;
}

/** What the trophy is, in words, for alt text and labels: "P1 trophy, 1972 World Touring Car Championship". */
export function trophyLabel(t: { position: number; championship: { name: string } }): string {
	return `${positionLabel(t.position)} trophy, ${t.championship.name}`;
}

/** Newest championship first; within one, P1 before P2 before P3. */
export function byNewest(a: Trophy, b: Trophy): number {
	return (
		(b.championship.endDate ?? '').localeCompare(a.championship.endDate ?? '') ||
		a.position - b.position ||
		a.id - b.id
	);
}

/**
 * Splits a driver's trophies into the trophy case at the top of their profile and the rest.
 * The case holds the driver's picks in their order. Without picks, it holds their best:
 * most wins first, then the newest.
 */
export function trophyCase(
	trophies: Trophy[],
	pinned: number[] = []
): { showcase: Trophy[]; rest: Trophy[] } {
	// A driver can hold the same trophy twice (one per class): keep one.
	const unique = [...new Map(trophies.map((t) => [t.id, t])).values()].sort(byNewest);
	const byId = new Map(unique.map((t) => [t.id, t]));
	let showcase = [...new Set(pinned)].map((id) => byId.get(id)).filter((t) => !!t);
	if (!showcase.length)
		showcase = [...unique].sort((a, b) => a.position - b.position || byNewest(a, b));
	showcase = showcase.slice(0, SHOWCASE_TROPHIES);
	return { showcase, rest: unique.filter((t) => !showcase.includes(t)) };
}

/** The picks from the settings form: ids the driver holds, at most five, no repeats. */
export function cleanPins(values: unknown[], held: Iterable<number>): number[] {
	const allowed = new Set(held);
	const ids = values
		.map((v) => Number(v))
		.filter((id) => Number.isSafeInteger(id) && allowed.has(id));
	return [...new Set(ids)].slice(0, SHOWCASE_TROPHIES);
}

/** Why this file can't be a trophy, or null when it can. */
export function trophyProblem(file: File): string | null {
	if (!file.name.toLowerCase().endsWith('.glb')) return 'The trophy must be a .glb file.';
	if (file.size > TROPHY_MAX_BYTES) return 'The trophy must be 20 MB or smaller.';
	return null;
}

/** True when the bytes start like a binary glTF file ("glTF", version 2). */
export function isGlb(bytes: ArrayBuffer): boolean {
	if (bytes.byteLength < 12) return false;
	const view = new DataView(bytes);
	return view.getUint32(0, true) === 0x46546c67 && view.getUint32(4, true) === 2;
}
