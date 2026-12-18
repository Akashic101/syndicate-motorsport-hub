import { describe, expect, it } from 'vitest';
import { parseFileName, parseSession } from './parse.ts';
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
