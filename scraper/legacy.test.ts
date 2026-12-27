import { describe, expect, it } from 'vitest';
import {
	achievementRule,
	championshipLinks,
	championshipSlug,
	championshipStatus,
	normaliseCategory,
	type LegacyAchievement
} from './legacy.ts';

const a = (subcategory: string | null, threshold: number | null): LegacyAchievement => ({
	id: 1,
	key: 'x',
	name: 'X',
	description: null,
	category: 'races',
	subcategory,
	threshold,
	level: 1,
	hidden: false
});

describe('achievementRule', () => {
	it('maps the subcategories the old admin app checked', () => {
		expect(achievementRule(a('Races driven', 10))).toEqual({ rule: 'races', threshold: 10 });
		expect(achievementRule(a('Wins', 5))).toEqual({ rule: 'wins', threshold: 5 });
		expect(achievementRule(a('podiums', 25))).toEqual({ rule: 'podiums', threshold: 25 });
		expect(achievementRule(a('Laps driven', 500))).toEqual({ rule: 'clean_laps', threshold: 500 });
		expect(achievementRule(a('Tracks', 25))).toEqual({ rule: 'tracks', threshold: 25 });
		expect(achievementRule(a('Cars', 50))).toEqual({ rule: 'cars', threshold: 50 });
		expect(achievementRule(a('Safety Rating', 3))).toEqual({ rule: 'safety', threshold: 3 });
	});

	it('leaves manual achievements alone', () => {
		expect(achievementRule(a('Lap-records', 10))).toBeNull();
		expect(achievementRule(a('League', 1))).toBeNull();
		expect(achievementRule(a('discord', 100))).toBeNull();
		expect(achievementRule(a(null, 1))).toBeNull();
		expect(achievementRule(a('Wins', null))).toBeNull();
	});
});

describe('normaliseCategory', () => {
	it('lowercases and folds special events', () => {
		expect(normaliseCategory('races')).toBe('races');
		expect(normaliseCategory('Special Events')).toBe('special');
		expect(normaliseCategory(null)).toBe('optional');
	});
});

describe('championships', () => {
	it('builds slugs', () => {
		expect(championshipSlug('Radical SR3 XXR', 2)).toBe('radical-sr3-xxr-2');
		expect(championshipSlug('Porsche Cup', 1)).toBe('porsche-cup');
		expect(championshipSlug('Rallye Monte-Carlo ’24', 1)).toBe('rallye-monte-carlo-24');
		expect(championshipSlug('!!!', 1)).toBe('championship');
	});

	it('maps statuses', () => {
		expect(championshipStatus('Finished')).toBe('finished');
		expect(championshipStatus('completed')).toBe('finished');
		expect(championshipStatus('Sign-ups open')).toBe('signup');
		expect(championshipStatus('Active')).toBe('running');
		expect(championshipStatus('Planned')).toBe('upcoming');
		expect(championshipStatus(null)).toBe('upcoming');
	});
});

describe('achievementRule with odd subcategories', () => {
	it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'Constructor '])(
		'has no rule for %j',
		(sub) => {
			expect(achievementRule(a(sub, 10))).toBeNull();
		}
	);
});

describe('championshipLinks', () => {
	it('keeps http(s) links', () => {
		expect(
			championshipLinks(' https://forms.example.test/signup ', 'http://example.test/info')
		).toEqual({
			sign_up_url: 'https://forms.example.test/signup',
			info_url: 'http://example.test/info'
		});
	});

	it('drops empty values', () => {
		expect(championshipLinks(null, undefined)).toEqual({ sign_up_url: null, info_url: null });
		expect(championshipLinks('', '   ')).toEqual({ sign_up_url: null, info_url: null });
	});

	it.each([
		'javascript:alert(document.cookie)',
		'JavaScript:alert(1)',
		'java\tscript:alert(1)',
		'java\nscript:alert(1)',
		'\u0001javascript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'vbscript:msgbox(1)',
		'file:///etc/passwd',
		'/relative/path',
		'//example.test/x',
		'see discord',
		'www.example.test'
	])('drops %j', (url) => {
		expect(championshipLinks(url, url)).toEqual({ sign_up_url: null, info_url: null });
	});
});
