import { describe, expect, it } from 'vitest';
import {
	allClues,
	directionArrow,
	distanceKm,
	rateGuess,
	searchCircuits,
	shareText,
	validGuesses,
	type Guess
} from './track-game.ts';

const spa = { id: 'spa', name: 'Spa', latitude: 50.437, longitude: 5.971 };
const zolder = { id: 'zolder', name: 'Zolder', latitude: 50.99, longitude: 5.257 };
const monza = { id: 'monza', name: 'Monza', latitude: 45.62, longitude: 9.29 };
const suzuka = { id: 'suzuka', name: 'Suzuka', latitude: 34.843, longitude: 136.541 };
const laguna = { id: 'laguna', name: 'Laguna Seca', latitude: 36.584, longitude: -121.753 };

describe('rateGuess', () => {
	it('gives distance, direction and colour', () => {
		expect(rateGuess(zolder, spa)).toMatchObject({ tone: 'close', arrow: '↘️' });
		expect(rateGuess(monza, spa)).toMatchObject({ tone: 'closer', arrow: '↖️' });
		expect(rateGuess(suzuka, spa).tone).toBe('far');
		expect(rateGuess(spa, spa)).toMatchObject({ km: 0, arrow: null, tone: 'correct' });
	});
	it('goes the short way round the globe', () => {
		expect(distanceKm(suzuka, laguna)).toBeGreaterThan(8500);
		expect(distanceKm(suzuka, laguna)).toBeLessThan(9100);
		expect(directionArrow(suzuka, laguna)).toBe('↗️');
	});
});

describe('validGuesses', () => {
	const known = (id: string) => id !== 'nonsense';
	it('drops unknown and repeated guesses', () => {
		expect(validGuesses(['a', 'nonsense', 'a', 'b'], 'x', known)).toEqual(['a', 'b']);
	});
	it('stops at the answer and at six', () => {
		expect(validGuesses(['a', 'x', 'b'], 'x', known)).toEqual(['a', 'x']);
		expect(validGuesses([...'abcdefgh'], 'x', known)).toHaveLength(6);
	});
});

describe('allClues', () => {
	const facts = {
		length_m: 7004,
		races: 1,
		last_winner: null,
		opened: null,
		layout_year: 1967,
		first_race: '2023-04-01T18:00:00+00:00',
		country: 'Belgium'
	};
	it('falls back when a fact is missing', () => {
		expect(allClues(facts).map((c) => c.value)).toEqual([
			'7.00 km',
			'1 race here',
			'1967',
			'Belgium'
		]);
		const bare = allClues({ ...facts, length_m: null, layout_year: null });
		expect(bare[0].value).toBe('Not on record');
		expect(bare[2]).toEqual({ label: 'First Syndicate race', value: '2023' });
	});
});

describe('searchCircuits', () => {
	const options = [
		{ id: '1', name: 'Nürburgring', country: 'Germany', aliases: ['Nürburgring Nordschleife'] },
		{ id: '2', name: 'Circuit Paul Armagnac', country: 'France', aliases: ['Nogaro'] },
		{ id: '3', name: 'Monza Circuit', country: 'Italy', aliases: [] }
	];
	const ids = (q: string) => searchCircuits(options, q).map((o) => o.id);
	it('finds names, other names and countries, ignoring accents', () => {
		expect(ids('nurburg')).toEqual(['1']);
		expect(ids('nogaro')).toEqual(['2']);
		expect(ids('italy')).toEqual(['3']);
		expect(ids(' ')).toEqual([]);
	});
});

describe('shareText', () => {
	const guesses: Guess[] = [
		{ id: 'a', name: 'Suzuka', km: 9000, arrow: '↖️', tone: 'far' },
		{ id: 'b', name: 'Spa', km: 0, arrow: null, tone: 'correct' }
	];
	it('shows the result without naming a circuit', () => {
		const reward = { xp: 32, points: 5, streak: 5 };
		expect(shareText({ number: 12, guesses, status: 'solved', reward }, 'https://x.test')).toBe(
			'🏁 Track of the Day #12 · 2/6\n🟥 ↖️\n🟪 🏆\n🔥 5-day streak\nhttps://x.test'
		);
	});
	it('marks a failed puzzle, and leaves out the streak for guests', () => {
		const text = shareText(
			{ number: 1, guesses: [guesses[0]], status: 'failed', reward: null },
			'u'
		);
		expect(text).toBe('🏁 Track of the Day #1 · DNF/6\n🟥 ↖️\nu');
	});
});
