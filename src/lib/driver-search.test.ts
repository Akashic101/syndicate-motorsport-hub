import { describe, expect, it } from 'vitest';
import { fold, searchDrivers } from './driver-search.ts';

const drivers = [
	{ guid: '76561198000000001', name: 'Max Verstappen', races: 10 },
	{ guid: '76561198000000002', name: 'Thomas Müller', races: 50 },
	{ guid: '76561198000000003', name: 'Maxine Racer', races: 5 },
	{ guid: '76561198000000004', name: 'Alex Maxwell', races: 80 },
	{ guid: '76561198000000005', name: 'Jo Max', races: 1 },
	{ guid: '76561198000000006', name: '[SYN] Mad Max', races: 3 }
];
const names = (q: string, limit?: number) => searchDrivers(drivers, q, limit).map((d) => d.name);

describe('fold', () => {
	it('drops accents and case', () => {
		expect(fold('  Müller Ñandú ')).toBe('muller nandu');
	});
});

describe('searchDrivers', () => {
	it('finds nothing for an empty input', () => {
		expect(names('  ')).toEqual([]);
	});

	it('puts names starting with the input first, then word starts, then the rest', () => {
		expect(names('max')).toEqual([
			'Max Verstappen',
			'Maxine Racer',
			'Alex Maxwell',
			'[SYN] Mad Max',
			'Jo Max'
		]);
	});

	it('ignores accents and case', () => {
		expect(names('MULLER')).toEqual(['Thomas Müller']);
	});

	it('matches every typed word, in any order', () => {
		expect(names('max ver')).toEqual(['Max Verstappen']);
		expect(names('racer maxi')).toEqual(['Maxine Racer']);
	});

	it('finds substrings inside names', () => {
		expect(names('stap')).toEqual(['Max Verstappen']);
	});

	it('finds a driver by Steam id', () => {
		expect(names('76561198000000002')).toEqual(['Thomas Müller']);
	});

	it('stops at the limit', () => {
		expect(names('a', 2)).toHaveLength(2);
	});
});
