import { describe, expect, it } from 'vitest';
import {
	cardLabel,
	downloadName,
	isWrappedFile,
	parseManifest,
	storyCards,
	wrappedBannerOn
} from './wrapped.ts';

const manifest = {
	year: 2026,
	guid: '76561198080371226',
	name: 'Akashic',
	version: 'db309462bfbb',
	generatedAt: '2026-12-10T11:10:24.788Z',
	files: [
		{ name: 'share.webp', width: 1200, height: 630, bytes: 1 },
		{ name: '02-grind.webp', width: 1080, height: 1920, bytes: 1 },
		{ name: '01-intro.webp', width: 1080, height: 1920, bytes: 1 }
	]
};

describe('parseManifest', () => {
	it('keeps the fields the site needs', () => {
		const m = parseManifest(manifest);
		expect(m).toEqual({
			year: 2026,
			guid: '76561198080371226',
			version: 'db309462bfbb',
			files: [
				{ name: 'share.webp', width: 1200, height: 630 },
				{ name: '02-grind.webp', width: 1080, height: 1920 },
				{ name: '01-intro.webp', width: 1080, height: 1920 }
			]
		});
	});

	it('drops files with odd names', () => {
		const m = parseManifest({
			...manifest,
			files: [
				{ name: '../index.json', width: 1, height: 1 },
				{ name: 'a/b.webp', width: 1, height: 1 },
				{ name: '01-intro.png', width: 1, height: 1 },
				{ name: '01-intro.webp', width: '1', height: 1 }
			]
		});
		expect(m?.files).toEqual([]);
	});

	it('rejects what is not a manifest', () => {
		expect(parseManifest(null)).toBeNull();
		expect(parseManifest('x')).toBeNull();
		expect(parseManifest({ year: 2026, guid: 'x' })).toBeNull();
	});
});

describe('storyCards', () => {
	it('sorts the cards and leaves out the share picture', () => {
		const m = parseManifest(manifest)!;
		expect(storyCards(m).map((f) => f.name)).toEqual(['01-intro.webp', '02-grind.webp']);
	});
});

describe('names', () => {
	it('labels cards', () => {
		expect(cardLabel('06-level-up.webp')).toBe('Level up');
		expect(cardLabel('01-intro.webp')).toBe('Intro');
		expect(cardLabel('07-xp.webp')).toBe('XP');
	});

	it('names downloads', () => {
		expect(downloadName(2026, '01-intro.webp')).toBe('syndicate-wrapped-2026-01-intro.webp');
	});

	it('accepts only plain webp names', () => {
		expect(isWrappedFile('share.webp')).toBe(true);
		expect(isWrappedFile('manifest.json')).toBe(false);
		expect(isWrappedFile('.webp')).toBe(false);
		expect(isWrappedFile('%2e%2e.webp')).toBe(false);
	});
});

describe('wrappedBannerOn', () => {
	it('runs until the last day, inclusive', () => {
		expect(wrappedBannerOn(new Date('2027-01-31T23:00:00Z'))).toBe(true);
		expect(wrappedBannerOn(new Date('2027-02-01T00:00:00Z'))).toBe(false);
	});
});
