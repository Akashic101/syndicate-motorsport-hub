/** Mapping from the old Supabase project's shapes to this project's. Pure functions, tested. */

import { httpUrl } from '../src/lib/safe-url.ts';
import { own } from './own.ts';

export interface LegacyAchievement {
	id: number;
	key: string;
	name: string;
	description: string | null;
	category: string | null;
	subcategory: string | null;
	threshold: number | null;
	level: number | null;
	hidden: boolean | null;
}

export type Rule = 'races' | 'wins' | 'podiums' | 'clean_laps' | 'tracks' | 'cars' | 'safety';

/** Subcategories the old admin app checked against driver numbers; everything else is awarded by hand. */
const RULES: Record<string, Rule> = {
	'races driven': 'races',
	wins: 'wins',
	podiums: 'podiums',
	'laps driven': 'clean_laps',
	tracks: 'tracks',
	cars: 'cars',
	'safety rating': 'safety' // threshold: C = 1, B = 2, A = 3, S = 4
};

export function achievementRule(a: LegacyAchievement): { rule: Rule; threshold: number } | null {
	const rule = own(RULES, (a.subcategory ?? '').trim().toLowerCase());
	if (!rule || a.threshold == null || a.threshold <= 0) return null;
	return { rule, threshold: a.threshold };
}

/** races | safety | community | optional | special */
export function normaliseCategory(category: string | null): string {
	const c = (category ?? '').trim().toLowerCase();
	if (c.startsWith('special')) return 'special';
	return c || 'optional';
}

export function slugify(text: string): string {
	return text
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** "Radical SR3 XXR", season 2 → radical-sr3-xxr-2; season 1 keeps the plain name. */
export function championshipSlug(name: string, season: number | null): string {
	const base = slugify(name) || 'championship';
	return season && season > 1 ? `${base}-${season}` : base;
}

export type ChampionshipStatus = 'upcoming' | 'signup' | 'running' | 'finished';

export function championshipStatus(status: string | null): ChampionshipStatus {
	const s = (status ?? '').trim().toLowerCase();
	if (/finish|complete|ended|done|over/.test(s)) return 'finished';
	if (/sign|regist|open/.test(s)) return 'signup';
	if (/run|active|ongoing|live|progress/.test(s)) return 'running';
	return 'upcoming';
}

/**
 * A championship's sign-up and info links from the old project's free-text fields. They are
 * shown as links, so anything but an absolute http(s) URL (javascript:, data:, …) is dropped.
 */
export function championshipLinks(
	signUp: string | null | undefined,
	moreInfo: string | null | undefined
): { sign_up_url: string | null; info_url: string | null } {
	return { sign_up_url: httpUrl(signUp), info_url: httpUrl(moreInfo) };
}
