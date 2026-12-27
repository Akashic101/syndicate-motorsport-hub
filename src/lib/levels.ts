// Driver levels. The database works out XP and levels (refresh_driver_xp, xp_level); this
// file has the same formula for showing progress, plus the titles. Keep both in step:
// level L needs 60 × (L − 1)^1.8 XP in total, and there is no top level.

const FACTOR = 60;
const POWER = 1.8;

/** Total XP needed to reach `level` (level 1 needs none). */
export function xpForLevel(level: number): number {
	return level <= 1 ? 0 : Math.ceil(FACTOR * (level - 1) ** POWER);
}

/** The level an XP total has reached (at least 1). */
export function levelFor(xp: number): number {
	let level = Math.floor((Math.max(xp, 0) / FACTOR) ** (1 / POWER)) + 1;
	// The estimate can be one off at the boundaries; settle it exactly.
	while (xpForLevel(level + 1) <= xp) level++;
	while (level > 1 && xpForLevel(level) > xp) level--;
	return level;
}

/** Where a driver stands within their current level. */
export function levelProgress(xp: number) {
	const level = levelFor(xp);
	const floor = xpForLevel(level);
	const next = xpForLevel(level + 1);
	return {
		level,
		xp,
		/** XP earned since reaching this level, and the XP the whole level spans. */
		into: xp - floor,
		span: next - floor,
		toNext: next - xp,
		/** 0–1, for a progress bar. */
		fraction: (xp - floor) / (next - floor),
		title: levelTitle(level),
		stars: levelStars(level)
	};
}

export const LEVEL_TITLES = [
	{ from: 1, title: 'Rookie' },
	{ from: 10, title: 'Club racer' },
	{ from: 25, title: 'Regular' },
	{ from: 40, title: 'Veteran' },
	{ from: 60, title: 'Pro' },
	{ from: 80, title: 'Legend' }
] as const;

export function levelTitle(level: number): string {
	let title: string = LEVEL_TITLES[0].title;
	for (const t of LEVEL_TITLES) if (level >= t.from) title = t.title;
	return title;
}

/** One star at level 125, two at 150, …: there is always a next milestone. */
export function levelStars(level: number): number {
	return level >= 125 ? Math.floor((level - 100) / 25) : 0;
}

export const XP_SOURCES = {
	race: 'Races',
	practice: 'Practice & qualifying',
	championship: 'Championships',
	achievement: 'Achievements',
	community: 'Community',
	game: 'Track of the Day'
} as const;
export type XpSource = keyof typeof XP_SOURCES;

/** Formats an XP amount: 1,234 XP. */
export function formatXp(xp: number): string {
	return `${xp.toLocaleString('en-GB')} XP`;
}
