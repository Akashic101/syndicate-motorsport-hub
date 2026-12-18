import { describe, expect, it } from 'vitest';
import { consistency, consistencyByDriver, phpRound } from './consistency';

const laps = (...ms: number[]) =>
	ms.map((lap_time_ms) => ({ driver_name: 'A', lap_time_ms, cuts: 0 }));

describe('consistency', () => {
	it('is the average of the other laps minus the best, without the first lap', () => {
		// First lap (120 s) is left out; best 90.0; others 90.6 and 91.2 → average 90.9.
		expect(consistency(laps(120_000, 90_000, 90_600, 91_200))).toEqual({
			seconds: 0.9,
			percent: 99
		});
	});

	it('needs at least two completed laps', () => {
		expect(consistency([])).toBeNull();
		expect(consistency(laps(90_000))).toBeNull();
	});

	it('leaves out laps with cuts, also for the best lap', () => {
		const result = consistency([
			{ driver_name: 'A', lap_time_ms: 100_000, cuts: 0 },
			{ driver_name: 'A', lap_time_ms: 85_000, cuts: 2 }, // faster, but cut
			{ driver_name: 'A', lap_time_ms: 90_000, cuts: 0 },
			{ driver_name: 'A', lap_time_ms: 91_000, cuts: 0 },
			{ driver_name: 'A', lap_time_ms: 92_000, cuts: 0 }
		]);
		expect(result).toEqual({ seconds: 1.5, percent: 98.33 });
	});

	it('leaves out laps 21 seconds or more slower than the best', () => {
		// 111.0 is exactly best + 21 and is dropped; 110.999 is kept.
		expect(consistency(laps(95_000, 90_000, 111_000, 91_000, 92_000))?.seconds).toBe(1.5);
		expect(consistency(laps(95_000, 90_000, 110_999, 91_000))?.seconds).toBe(10.9995);
	});

	it('is null when no laps are left or they are all the same', () => {
		expect(consistency(laps(95_000, 90_000))).toBeNull();
		expect(consistency(laps(95_000, 90_000, 91_000, 91_000))).toBeNull();
	});

	it('keeps a lap equal to the best that is not the best lap itself', () => {
		// Best is the earliest 90.0; the second 90.0 and 92.0 count → average 91.0.
		expect(consistency(laps(95_000, 90_000, 90_000, 92_000))?.seconds).toBe(1);
	});

	it('can use the first lap as the best lap', () => {
		// Best 90.0 is lap 1, which is then left out once; 91.0 and 93.0 count.
		expect(consistency(laps(90_000, 91_000, 93_000))?.seconds).toBe(2);
	});

	it('treats a LapTime of 99999 as a lap without time', () => {
		expect(consistency(laps(99_999, 90_000))).toBeNull();
		expect(consistency(laps(95_000, 99_999, 90_000, 91_000, 92_000))?.seconds).toBe(1.5);
	});

	it('groups laps by driver name and skips laps without one', () => {
		const result = consistencyByDriver([
			...laps(95_000, 90_000, 91_000, 92_000),
			{ driver_name: 'B', lap_time_ms: 80_000, cuts: 0 },
			{ driver_name: null, lap_time_ms: 80_000, cuts: 0 },
			{ driver_name: 'B', lap_time_ms: 80_000, cuts: 0 },
			{ driver_name: 'B', lap_time_ms: 81_000, cuts: 0 },
			{ driver_name: 'B', lap_time_ms: 83_000, cuts: 0 }
		]);
		expect([...result.keys()]).toEqual(['A', 'B']);
		expect(result.get('B')?.seconds).toBe(1.3333);
	});
});

describe('phpRound', () => {
	it('rounds half away from zero without float noise', () => {
		expect(phpRound(1.005, 2)).toBe(1.01);
		expect(phpRound(-2.5, 0)).toBe(-3);
		expect(phpRound(98.33333, 2)).toBe(98.33);
	});
});
