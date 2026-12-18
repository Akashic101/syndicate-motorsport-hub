import { describe, expect, it } from 'vitest';
import {
	formValues,
	iconProblem,
	keyFromName,
	parseAchievementForm,
	ruleLabel,
	ruleValue
} from './admin-achievements.ts';

function form(fields: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return f;
}

const base = {
	name: 'Night Owl',
	description: 'Race after midnight.',
	category: 'special',
	level: '2',
	sort_order: '60'
};

describe('parseAchievementForm', () => {
	it('makes the key from the name when none is given', () => {
		const p = parseAchievementForm(form({ ...base, hidden: 'on' }));
		expect(p).toEqual({
			ok: true,
			value: {
				key: 'night_owl',
				name: 'Night Owl',
				description: 'Race after midnight.',
				category: 'special',
				level: 2,
				hidden: true,
				rule: null,
				threshold: null,
				sort_order: 60
			}
		});
	});

	it('needs a threshold for automatic ones, and drops it for hand-only ones', () => {
		const missing = parseAchievementForm(form({ ...base, rule: 'races' }));
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(missing.errors.threshold).toBeDefined();

		const hand = parseAchievementForm(form({ ...base, rule: '', threshold: '5' }));
		expect(hand.ok && hand.value.threshold).toBeNull();

		const safety = parseAchievementForm(form({ ...base, rule: 'safety', threshold: '5' }));
		expect(safety.ok).toBe(false);
	});

	it('takes the consistency threshold as a percent and keeps it in hundredths', () => {
		const p = parseAchievementForm(form({ ...base, rule: 'consistency', threshold: '99.5' }));
		expect(p.ok && p.value.threshold).toBe(9950);
		const tooHigh = parseAchievementForm(form({ ...base, rule: 'consistency', threshold: '101' }));
		expect(!tooHigh.ok && tooHigh.errors.threshold).toMatch(/percentage/);
		expect(formValues(form({ ...base, rule: 'consistency', threshold: '99.25' })).threshold).toBe(
			9925
		);
	});

	it('rejects unknown choices and bad keys', () => {
		const p = parseAchievementForm(
			form({ ...base, key: 'Bad Key', category: 'nope', level: '9', rule: 'laps', threshold: '5' })
		);
		expect(p.ok).toBe(false);
		if (!p.ok) expect(Object.keys(p.errors).sort()).toEqual(['category', 'key', 'level', 'rule']);
	});
});

describe('labels', () => {
	it('describes rules and values', () => {
		expect(ruleLabel('races', 50)).toBe('Automatic: 50 races');
		expect(ruleLabel('safety', 3)).toBe('Automatic: safety rating A');
		expect(ruleLabel(null, null)).toBe('By hand only');
		expect(ruleValue('safety', 4)).toBe('S');
		expect(ruleValue('wins', 12)).toBe('12');
		expect(ruleLabel('consistency', 9950)).toBe('Automatic: race consistency 99.50%');
		expect(ruleValue('consistency', 9973)).toBe('99.73%');
		expect(keyFromName('Fast Lapper! Über')).toBe('fast_lapper_uber');
	});
});

describe('iconProblem', () => {
	it('accepts small WebP and PNG only', () => {
		expect(iconProblem(new File(['x'], 'a.webp', { type: 'image/webp' }))).toBeNull();
		expect(iconProblem(new File(['x'], 'a.gif', { type: 'image/gif' }))).toMatch(/WebP or PNG/);
		const big = new File([new Uint8Array(1024 * 1024 + 1)], 'a.png', { type: 'image/png' });
		expect(iconProblem(big)).toMatch(/1 MB/);
	});
});
