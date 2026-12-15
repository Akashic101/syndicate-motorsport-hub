import { describe, expect, it } from 'vitest';
import { levelFor, levelProgress, levelStars, levelTitle, xpForLevel } from './levels.ts';

describe('levelFor', () => {
	// The same boundaries the database's xp_level() gives.
	it.each([
		[0, 1],
		[59, 1],
		[60, 2],
		[727, 4],
		[728, 5],
		[3131, 9],
		[3132, 10],
		[234582, 100],
		[10_000_000, 797]
	])('%i XP is level %i', (xp, level) => {
		expect(levelFor(xp)).toBe(level);
	});
	it('never goes below level 1', () => {
		expect(levelFor(-5)).toBe(1);
	});
});

describe('xpForLevel', () => {
	it('is the first XP total of each level', () => {
		for (let l = 2; l < 300; l++) {
			expect(levelFor(xpForLevel(l))).toBe(l);
			expect(levelFor(xpForLevel(l) - 1)).toBe(l - 1);
		}
	});
});

describe('levelProgress', () => {
	it('splits the XP into the current level', () => {
		const p = levelProgress(1000);
		expect(p.level).toBe(5);
		expect(p.into).toBe(1000 - 728);
		expect(p.toNext).toBe(xpForLevel(6) - 1000);
		expect(p.fraction).toBeGreaterThan(0);
		expect(p.fraction).toBeLessThan(1);
	});
});

describe('titles and stars', () => {
	it('names the level bands', () => {
		expect(levelTitle(1)).toBe('Rookie');
		expect(levelTitle(24)).toBe('Club racer');
		expect(levelTitle(25)).toBe('Regular');
		expect(levelTitle(80)).toBe('Legend');
		expect(levelTitle(400)).toBe('Legend');
	});
	it('adds a star every 25 levels from 125', () => {
		expect(levelStars(124)).toBe(0);
		expect(levelStars(125)).toBe(1);
		expect(levelStars(174)).toBe(2);
	});
});
