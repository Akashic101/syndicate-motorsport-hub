import { describe, expect, it } from 'vitest';
import { FutureSessionError, MAX_FUTURE_MS, parseFileName, parseSession } from './parse.ts';
import type { RawSession } from './types.ts';

const BASE = 'http://example.test:8092';
const ZERO_CLASS = '00000000-0000-0000-0000-000000000000';

function driver(guid: string, name: string, extra: Partial<{ Nation: string; Team: string }> = {}) {
	return {
		Guid: guid,
		GuidsList: [guid],
		Name: name,
		Nation: '',
		Team: '',
		ClassID: ZERO_CLASS,
		...extra
	};
}

/** Version 0 (2022): null arrays, relative timestamps, no weather. */
const v0: RawSession = {
	Version: 0,
	Cars: [
		{
			CarId: 0,
			Driver: driver('1', 'Alice', { Nation: 'GER' }),
			Model: 'car_a',
			Skin: 'red',
			ClassID: ZERO_CLASS
		},
		{ CarId: 1, Driver: driver('', ''), Model: 'car_a', Skin: 'blue', ClassID: ZERO_CLASS }
	],
	Events: null,
	Laps: [
		{
			CarId: 0,
			CarModel: 'car_a',
			Cuts: 0,
			DriverGuid: '1',
			DriverName: 'Alice',
			LapTime: 90000,
			Sectors: [30000, 30000, 30000],
			Timestamp: 2256284,
			Tyre: 'M',
			ClassID: ZERO_CLASS,
			SpeedTrapHits: null,
			Conditions: null
		},
		{
			CarId: 0,
			CarModel: 'car_a',
			Cuts: 2,
			DriverGuid: '1',
			DriverName: 'Alice',
			LapTime: 89000,
			Sectors: [29000, 30000, 30000],
			Timestamp: 2346284,
			Tyre: 'M',
			ClassID: ZERO_CLASS,
			SpeedTrapHits: null,
			Conditions: null
		}
	],
	Result: null,
	Penalties: null,
	TrackConfig: '',
	TrackName: 'ks_vallelunga',
	Type: 'QUALIFY',
	Date: '2022-11-16T22:17:00+01:00',
	SessionFile: '2022_11_16_22_17_QUALIFY',
	SessionConfig: { name: '' },
	ChampionshipID: '',
	RaceWeekendID: '',
	EventName: ''
};

/** Version 7 (2024+): weather per lap, penalties in nanoseconds, unix timestamps. */
const v7: RawSession = {
	Version: 7,
	Cars: [
		{ CarId: 3, Driver: driver('1', 'Alice'), Model: 'car_b', ClassID: ZERO_CLASS },
		{ CarId: 3, Driver: driver('2', 'Bob', { Team: 'Fast' }), Model: 'car_b', ClassID: ZERO_CLASS }
	],
	Events: [
		{
			CarId: 3,
			Driver: driver('1', 'Alice'),
			OtherCarId: 0,
			OtherDriver: {
				Guid: '',
				GuidsList: null,
				Name: '',
				Nation: '',
				Team: '',
				ClassID: ZERO_CLASS
			},
			ImpactSpeed: 12.5,
			Type: 'COLLISION_WITH_ENV',
			WorldPosition: { X: 1, Y: 2, Z: 3 },
			RelPosition: { X: 0.1, Y: 0.2, Z: 0.3 },
			Timestamp: 1796763162,
			AfterSessionEnd: false,
			ReplayURL: '/content/replays/1.gif'
		}
	],
	Laps: [
		{
			CarId: 3,
			CarModel: 'car_b',
			Cuts: 0,
			DriverGuid: '2',
			DriverName: 'Bob',
			LapTime: 100000,
			Sectors: [50000, 50000],
			Timestamp: 1796763260,
			Tyre: 'S',
			ClassID: ZERO_CLASS,
			ContributedToFastestLap: true,
			SpeedTrapHits: [],
			Conditions: {
				Ambient: 29,
				Road: 38,
				Grip: 0.97,
				WindSpeed: 3,
				WindDirection: 31,
				RainIntensity: 0,
				RainWetness: 0,
				RainWater: 0
			}
		}
	],
	Result: [
		{
			CarId: 3,
			CarModel: 'car_b',
			DriverGuid: '2',
			DriverName: 'Bob',
			BestLap: 100000,
			TotalTime: 1533215,
			NumLaps: 13,
			HasPenalty: true,
			PenaltyTime: 5_000_000_000,
			LapPenalty: 0,
			Disqualified: false,
			ClassID: ZERO_CLASS,
			GridPosition: 2
		},
		{
			CarId: 3,
			CarModel: 'car_b',
			DriverGuid: '1',
			DriverName: 'Alice',
			BestLap: 999999999,
			TotalTime: 0,
			NumLaps: 0,
			HasPenalty: false,
			PenaltyTime: 0,
			LapPenalty: 0,
			Disqualified: false,
			ClassID: ZERO_CLASS,
			GridPosition: 0
		},
		{
			CarId: 3,
			CarModel: 'car_b',
			DriverGuid: '2',
			DriverName: 'Bob',
			BestLap: 0,
			TotalTime: 0,
			NumLaps: 0,
			ClassID: ZERO_CLASS,
			GridPosition: 0
		}
	],
	Penalties: [
		{
			DriverName: 'Bob',
			DriverGUID: '2',
			CarID: 3,
			GivenOnLap: 4,
			GivenAtTime: '2024-03-23T22:15:43.191886+01:00',
			InfractionType: 0,
			PenaltyType: 6,
			BoPAmount: 0,
			BoPClearedInNumLaps: 0,
			DriveThroughNumLaps: 0,
			TimePenaltyDuration: 5_000_000_000
		}
	],
	TrackConfig: 'gp',
	TrackName: 'vilareal',
	Type: 'RACE',
	Date: '2026-12-08T22:21:00+01:00',
	SessionFile: '2026_12_8_22_21_RACE',
	SessionConfig: null,
	ChampionshipID: 'abc',
	RaceWeekendID: '',
	EventName: 'Tuesday Race'
};

describe('parseFileName', () => {
	it('splits type and variant', () => {
		expect(parseFileName('2026_12_8_22_21_RACE')).toEqual({ type: 'RACE', variant: null });
		expect(parseFileName('2023_10_20_21_13_PRACTICE-time-attack')).toEqual({
			type: 'PRACTICE',
			variant: 'time-attack'
		});
		expect(parseFileName('2023_1_5_1_8_RACE-combined')).toEqual({
			type: 'RACE',
			variant: 'combined'
		});
		expect(parseFileName('nonsense')).toEqual({ type: null, variant: null });
	});
});

describe('parseSession version 0', () => {
	const p = parseSession(v0, { fileName: '2022_11_16_22_17_QUALIFY', baseUrl: BASE });

	it('handles null arrays', () => {
		expect(p.results).toEqual([]);
		expect(p.events).toEqual([]);
		expect(p.penalties).toEqual([]);
		expect(p.session.event_count).toBe(0);
		expect(p.session.leader_guid).toBeNull();
	});

	it('keeps relative timestamps raw without inventing a date', () => {
		expect(p.laps[0]!.timestamp_raw).toBe(2256284);
		expect(p.laps[0]!.completed_at).toBeNull();
		expect(p.laps[0]!.ambient_temp).toBeNull();
	});

	it('numbers laps per driver and keeps cut laps', () => {
		expect(p.laps.map((l) => [l.lap_number, l.cuts])).toEqual([
			[1, 0],
			[2, 2]
		]);
	});

	it('ignores empty entry-list slots and the zero class id', () => {
		expect(p.session.car_count).toBe(1);
		expect(p.cars[1]!.driver_guid).toBeNull();
		expect(p.cars[0]!.class_id).toBeNull();
		expect(p.drivers).toEqual([
			expect.objectContaining({ guid: '1', name: 'Alice', nation: 'GER', team: null })
		]);
		expect(p.session.championship_id).toBeNull();
	});
});

describe('parseSession version 7', () => {
	const p = parseSession(v7, { fileName: '2026_12_8_22_21_RACE', baseUrl: BASE });

	it('converts sentinels and nanoseconds', () => {
		const [bob, alice, bobAgain] = p.results;
		expect(bob).toMatchObject({
			position: 1,
			best_lap_ms: 100000,
			total_time_ms: 1533215,
			penalty_time_ms: 5000,
			grid_position: 2
		});
		expect(alice).toMatchObject({
			position: 2,
			best_lap_ms: null,
			total_time_ms: null,
			grid_position: null
		});
		expect(bobAgain).toMatchObject({ position: 3, best_lap_ms: null });
		expect(p.penalties[0]).toMatchObject({ time_penalty_ms: 5000, given_on_lap: 4 });
		expect(p.penalties[0]!.given_at?.toISOString()).toBe('2024-03-23T21:15:43.191Z');
	});

	it('works out race consistency per driver, as simresults.net does', () => {
		const lap = (ms: number) => ({ ...v7.Laps![0]!, LapTime: ms });
		const raced = parseSession(
			{ ...v7, Laps: [lap(120_000), lap(90_000), lap(90_600), lap(91_200)] },
			{ fileName: '2026_12_8_22_21_RACE', baseUrl: BASE }
		);
		// Bob: best 90.0, average of the counted laps 90.9 → 99.00%; Alice has no laps.
		expect(raced.results.map((r) => r.consistency_pct)).toEqual([99, null, 99]);
		expect(p.results.map((r) => r.consistency_pct)).toEqual([null, null, null]);
	});

	it('reads weather and unix timestamps', () => {
		const lap = p.laps[0]!;
		expect(lap).toMatchObject({
			ambient_temp: 29,
			road_temp: 38,
			grip: 0.97,
			sectors_ms: [50000, 50000],
			speed_trap_hits: null
		});
		expect(lap.completed_at?.toISOString()).toBe(new Date(1796763260 * 1000).toISOString());
	});

	it('makes replay links absolute and drops the empty other driver', () => {
		expect(p.events[0]).toMatchObject({
			replay_url: 'http://example.test:8092/content/replays/1.gif',
			other_driver_guid: null,
			other_car_id: null,
			impact_speed: 12.5
		});
	});

	it('keeps duplicate car ids and counts each driver once', () => {
		expect(p.cars.map((c) => [c.idx, c.car_id])).toEqual([
			[0, 3],
			[1, 3]
		]);
		expect(p.session).toMatchObject({
			type: 'RACE',
			variant: null,
			track_config: 'gp',
			driver_count: 2,
			leader_name: 'Bob',
			championship_id: 'abc',
			race_weekend_id: null
		});
		expect(p.drivers.map((d) => d.guid)).toEqual(['1', '2']);
		expect(p.drivers[1]!.team).toBe('Fast');
	});
});

describe('replay links', () => {
	const replay = (url: string | null | undefined, baseUrl = BASE) =>
		parseSession(
			{ ...v7, Events: [{ ...v7.Events![0]!, ReplayURL: url }] },
			{ fileName: '2026_12_8_22_21_RACE', baseUrl }
		).events[0]!.replay_url;

	it('resolves relative links against the server', () => {
		expect(replay('/content/replays/1.gif')).toBe('http://example.test:8092/content/replays/1.gif');
		expect(replay('content/replays/1.gif')).toBe('http://example.test:8092/content/replays/1.gif');
		expect(replay('  /content/replays/1.gif  ')).toBe(
			'http://example.test:8092/content/replays/1.gif'
		);
	});

	it('keeps absolute http(s) links', () => {
		expect(replay('https://cdn.example.test/r.gif')).toBe('https://cdn.example.test/r.gif');
		expect(replay('//cdn.example.test/r.gif')).toBe('http://cdn.example.test/r.gif');
	});

	it.each([
		'javascript:alert(1)',
		'JavaScript:alert(1)',
		' javascript:alert(1)',
		'java\tscript:alert(1)',
		'java\nscript:alert(1)',
		'java\rscript:alert(1)',
		'\u0000javascript:alert(1)',
		'javascript\u0000:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'data:image/gif;base64,R0lGOD',
		'vbscript:msgbox(1)',
		'file:///etc/passwd',
		'blob:http://x/1',
		'ftp://x/y',
		'mailto:a@b.c',
		'about:blank',
		'/content/\u0007x.gif'
	])('drops %j', (url) => {
		expect(replay(url)).toBeNull();
	});

	it('keeps an entity-encoded scheme harmless (it is a relative path, not a scheme)', () => {
		expect(replay('&#106;avascript:alert(1)')).toBe(
			'http://example.test:8092/&#106;avascript:alert(1)'
		);
	});

	it('is null for empty values', () => {
		expect(replay('')).toBeNull();
		expect(replay('   ')).toBeNull();
		expect(replay(null)).toBeNull();
		expect(replay(undefined)).toBeNull();
	});

	it('is null when the server base URL is not http(s)', () => {
		expect(replay('/content/r.gif', 'javascript:alert(1)//')).toBeNull();
		expect(replay('/content/r.gif', 'not a url')).toBeNull();
	});
});

describe('future-dated sessions', () => {
	// v7 is dated 2026-12-08T22:21:00+01:00.
	const sessionTime = new Date('2026-12-08T22:21:00+01:00').getTime();
	const parseAt = (now: number, raw: RawSession = v7) =>
		parseSession(raw, { fileName: '2026_12_8_22_21_RACE', baseUrl: BASE, now: new Date(now) });

	it('allows a day of clock skew', () => {
		expect(MAX_FUTURE_MS).toBe(24 * 60 * 60 * 1000);
	});

	it('accepts sessions in the past, now and less than a day ahead', () => {
		expect(parseAt(sessionTime + 365 * 86_400_000).session.date.getTime()).toBe(sessionTime);
		expect(() => parseAt(sessionTime)).not.toThrow();
		expect(() => parseAt(sessionTime - 3_600_000)).not.toThrow();
		expect(() => parseAt(sessionTime - MAX_FUTURE_MS + 1)).not.toThrow();
	});

	it('accepts a session exactly one day ahead', () => {
		expect(() => parseAt(sessionTime - MAX_FUTURE_MS)).not.toThrow();
	});

	it('refuses a session one millisecond more than a day ahead', () => {
		expect(() => parseAt(sessionTime - MAX_FUTURE_MS - 1)).toThrow(FutureSessionError);
	});

	it('refuses a session years ahead, with the file name and date in the message', () => {
		const raw = { ...v7, Date: '2099-01-01T00:00:00Z' };
		const err = (() => {
			try {
				parseAt(sessionTime, raw);
			} catch (e) {
				return e;
			}
		})();
		expect(err).toBeInstanceOf(FutureSessionError);
		expect(err).toBeInstanceOf(Error);
		expect((err as Error).message).toContain('2026_12_8_22_21_RACE');
		expect((err as Error).message).toContain('2099-01-01T00:00:00.000Z');
	});

	it('refuses a far-future year that would pin a driver name', () => {
		expect(() => parseAt(Date.now(), { ...v7, Date: '9999-12-31T23:59:59Z' })).toThrow(
			FutureSessionError
		);
	});

	it('uses the real clock when no time is given', () => {
		expect(() =>
			parseSession(
				{ ...v7, Date: new Date(Date.now() + 2 * MAX_FUTURE_MS).toISOString() },
				{ fileName: 'x', baseUrl: BASE }
			)
		).toThrow(FutureSessionError);
		expect(() =>
			parseSession(
				{ ...v7, Date: new Date(Date.now() + MAX_FUTURE_MS / 2).toISOString() },
				{ fileName: 'x', baseUrl: BASE }
			)
		).not.toThrow();
	});

	it('still refuses a missing date with a plain error', () => {
		expect(() => parseAt(sessionTime, { ...v7, Date: '0001-01-01T00:00:00Z' })).toThrow(
			/no valid Date/
		);
		try {
			parseAt(sessionTime, { ...v7, Date: 'garbage' });
		} catch (e) {
			expect(e).not.toBeInstanceOf(FutureSessionError);
		}
	});
});
