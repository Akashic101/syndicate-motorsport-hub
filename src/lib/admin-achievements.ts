/** The achievement form on the admin pages: choices, labels and checking what was entered. */

export const CATEGORIES = ['races', 'safety', 'community', 'optional', 'special'] as const;
export const RULES = [
	'races',
	'wins',
	'podiums',
	'clean_laps',
	'tracks',
	'cars',
	'safety',
	'consistency'
] as const;
export const LEVELS = ['Bronze', 'Silver', 'Gold', 'Platinum'] as const;
export const SAFETY = ['C', 'B', 'A', 'S'] as const;

const RULE_WORDS: Record<(typeof RULES)[number], string> = {
	races: 'races',
	wins: 'wins',
	podiums: 'podiums',
	clean_laps: 'clean laps',
	tracks: 'tracks raced',
	cars: 'cars raced',
	safety: 'safety rating',
	consistency: 'race consistency'
};

export function ruleName(rule: string): string {
	return RULE_WORDS[rule as (typeof RULES)[number]] ?? rule;
}

/**
 * "Automatic: 50 races", "Automatic: safety rating A", "Automatic: race consistency 99.50%"
 * or "By hand only".
 */
export function ruleLabel(rule: string | null, threshold: number | null): string {
	if (!rule || threshold == null) return 'By hand only';
	if (rule === 'safety' || rule === 'consistency')
		return `Automatic: ${ruleName(rule)} ${ruleValue(rule, threshold)}`;
	return `Automatic: ${threshold} ${ruleName(rule)}`;
}

/**
 * A counted value as the rule says it: 52 → "52", safety 3 → "A", consistency 9950 → "99.50%"
 * (consistency is counted in hundredths of a percent: the best finished race).
 */
export function ruleValue(rule: string | null, value: number): string {
	if (rule === 'safety') return SAFETY[value - 1] ?? String(value);
	if (rule === 'consistency') return `${(value / 100).toFixed(2)}%`;
	return String(value);
}

/** The consistency threshold as typed in the form, a percent ("99.5"), in hundredths (9950). */
function percentToHundredths(raw: string): number | null {
	if (!raw) return null;
	const n = Number(raw);
	return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export interface AchievementInput {
	key: string;
	name: string;
	description: string;
	category: string;
	level: number;
	hidden: boolean;
	rule: string | null;
	threshold: number | null;
	sort_order: number;
}

export type Parsed =
	| { ok: true; value: AchievementInput }
	| { ok: false; errors: Partial<Record<keyof AchievementInput, string>> };

const text = (form: FormData, name: string) => {
	const v = form.get(name);
	return typeof v === 'string' ? v.trim() : '';
};

/** "Fast Lapper!" → "fast_lapper" */
export function keyFromName(name: string): string {
	return name
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 60);
}

export function parseAchievementForm(form: FormData): Parsed {
	const errors: Partial<Record<keyof AchievementInput, string>> = {};
	const name = text(form, 'name');
	const key = text(form, 'key') || keyFromName(name);
	const description = text(form, 'description');
	const category = text(form, 'category');
	const level = Number(text(form, 'level'));
	const rule = text(form, 'rule') || null;
	const thresholdRaw = text(form, 'threshold');
	const threshold =
		rule === 'consistency'
			? percentToHundredths(thresholdRaw)
			: thresholdRaw
				? Number(thresholdRaw)
				: null;
	const sortRaw = text(form, 'sort_order');
	const sort_order = sortRaw ? Number(sortRaw) : 0;

	if (!/^[a-z0-9_]{1,60}$/.test(key))
		errors.key = 'Use 1–60 lowercase letters, digits and underscores.';
	if (!name || name.length > 80) errors.name = 'Give it a name of up to 80 characters.';
	if (!description || description.length > 300)
		errors.description = 'Describe it in up to 300 characters.';
	if (!(CATEGORIES as readonly string[]).includes(category)) errors.category = 'Pick a category.';
	if (!Number.isInteger(level) || level < 1 || level > 4) errors.level = 'Pick a level.';
	if (rule !== null && !(RULES as readonly string[]).includes(rule))
		errors.rule = 'Pick what it counts.';
	if (rule) {
		const max = rule === 'safety' ? 4 : rule === 'consistency' ? 10_000 : 1_000_000;
		if (threshold === null || !Number.isInteger(threshold) || threshold < 1 || threshold > max)
			errors.threshold =
				rule === 'safety'
					? 'Pick the safety rating needed.'
					: rule === 'consistency'
						? 'Enter a percentage between 0.01 and 100.'
						: 'Enter a whole number of 1 or more.';
	}
	if (!Number.isInteger(sort_order) || Math.abs(sort_order) > 1_000_000)
		errors.sort_order = 'Enter a whole number.';

	if (Object.keys(errors).length) return { ok: false, errors };
	return {
		ok: true,
		value: {
			key,
			name,
			description,
			category,
			level,
			hidden: form.get('hidden') === 'on',
			rule,
			threshold: rule ? threshold : null,
			sort_order
		}
	};
}

/** Icons: small square pictures, stored in the public "achievements" bucket. */
export const ICON_TYPES = { 'image/webp': 'webp', 'image/png': 'png' } as const;
export const ICON_MAX_BYTES = 1024 * 1024;

export function iconProblem(file: File): string | null {
	if (!(file.type in ICON_TYPES)) return 'The icon must be a WebP or PNG picture.';
	if (file.size > ICON_MAX_BYTES) return 'The icon must be 1 MB or smaller.';
	return null;
}

/** What was entered, to fill the form again after a problem. */
export function formValues(form: FormData): Partial<AchievementInput> {
	const num = (name: string) => {
		const n = Number(text(form, name));
		return text(form, name) && Number.isFinite(n) ? n : undefined;
	};
	return {
		key: text(form, 'key'),
		name: text(form, 'name'),
		description: text(form, 'description'),
		category: text(form, 'category'),
		level: num('level'),
		hidden: form.get('hidden') === 'on',
		rule: text(form, 'rule') || null,
		threshold:
			text(form, 'rule') === 'consistency'
				? (percentToHundredths(text(form, 'threshold')) ?? null)
				: (num('threshold') ?? null),
		sort_order: num('sort_order')
	};
}
