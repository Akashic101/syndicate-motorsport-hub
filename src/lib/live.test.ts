import { describe, expect, it } from 'vitest';
import { ordinal } from './corner.ts';
import {
	isNewBest,
	lapMs,
	liveOrder,
	parseJoinLink,
	parseRaceControl,
	progress,
	timeLeft,
	weatherLabel,
	type LiveServer
} from './live.ts';

const server = { slug: 'server-1', name: 'Syndicate Motorsports #1' };
const now = Date.parse('2026-12-11T20:00:00Z');

describe('parseRaceControl', () => {
	it('reads the session, conditions and connected drivers in running order', () => {
		const live = parseRaceControl(
			server,
			{
				SessionInfo: {
					Track: 'ks_brands_hatch',
					TrackConfig: 'indy',
					Type: 3,
					Time: 30,
					Laps: 0,
					CurrentSessionIndex: 2,
					SessionCount: 3,
					AmbientTemp: 22,
					RoadTemp: 31,
					WeatherGraphics: 'sol_03_scattered_clouds_type=17_time=0_mult=0_start=1752328800'
				},
				TrackInfo: { name: 'Brands Hatch - Indy' },
				SessionStartTime: '2026-12-11T19:50:00Z',
				ConnectedDrivers: {
					Drivers: {
						b: {
							CarInfo: { DriverName: 'Ben', DriverGUID: 'b', CarName: 'Ginetta', CarModel: 'g40' },
							Position: 2,
							TotalNumLaps: 5,
							Split: '+1.204',
							IsInPits: true,
							Cars: { g40: { BestLap: 61_500_000_000, LastLap: 62_000_000_000 } }
						},
						a: {
							CarInfo: { DriverName: 'Anna', DriverGUID: 'a', CarName: 'Ginetta', CarModel: 'g40' },
							Position: 1,
							TotalNumLaps: 6,
							Cars: { g40: { BestLap: 60_123_000_000 } }
						},
						c: { CarInfo: { DriverName: ' ', CarName: '' }, Position: 3 },
						s: { CarInfo: { DriverName: 'Spec', IsSpectator: true } }
					},
					GUIDsInPositionalOrder: ['a', 'b']
				}
			},
			now
		);
		expect(live).toEqual({
			slug: 'server-1',
			name: 'Syndicate Motorsports #1',
			track: 'ks_brands_hatch',
			trackConfig: 'indy',
			trackName: 'Brands Hatch - Indy',
			session: 'Race',
			laps: null,
			minutes: 30,
			startedAt: '2026-12-11T19:50:00.000Z',
			endsAt: '2026-12-11T20:20:00.000Z',
			sessionNumber: 3,
			sessionCount: 3,
			airTemp: 22,
			roadTemp: 31,
			weather: 'Scattered clouds',
			join: null,
			records: {},
			drivers: [
				{
					guid: 'a',
					name: 'Anna',
					car: 'Ginetta',
					carModel: 'g40',
					position: 1,
					laps: 6,
					bestMs: 60123,
					lastMs: null,
					gap: null,
					inPits: false,
					finished: false
				},
				{
					guid: 'b',
					name: 'Ben',
					car: 'Ginetta',
					carModel: 'g40',
					position: 2,
					laps: 5,
					bestMs: 61500,
					lastMs: 62000,
					gap: '+1.204',
					inPits: true,
					finished: false
				},
				{
					guid: 'c',
					name: 'Driver',
					car: null,
					carModel: '',
					position: 3,
					laps: 0,
					bestMs: null,
					lastMs: null,
					gap: null,
					inPits: false,
					finished: false
				}
			]
		});
		expect(progress(live, now)).toBeCloseTo(1 / 3);
	});

	it('orders practice and qualifying by best lap, with the gap to the fastest', () => {
		const live = parseRaceControl(server, {
			SessionInfo: { Type: 2 },
			ConnectedDrivers: {
				Drivers: {
					slow: { CarInfo: { DriverGUID: 'slow' }, Position: 1, Cars: { x: { BestLap: 91_250 } } },
					none: { CarInfo: { DriverGUID: 'none' }, Position: 2 },
					fast: { CarInfo: { DriverGUID: 'fast' }, Position: 3, Cars: { x: { BestLap: 90_000 } } }
				}
			}
		});
		expect(live.drivers.map((d) => [d.guid, d.position, d.gap])).toEqual([
			['fast', 1, null],
			['slow', 2, '+1.250'],
			['none', 3, null]
		]);
	});

	it('has no end time for races over laps or sessions already over', () => {
		const laps = parseRaceControl(server, { SessionInfo: { Type: 3, Laps: 12, Time: 0 } }, now);
		expect([laps.laps, laps.endsAt]).toEqual([12, null]);
		const over = parseRaceControl(
			server,
			{ SessionInfo: { Type: 1, Time: 10 }, SessionStartTime: '2026-12-11T19:00:00Z' },
			now
		);
		expect([over.session, over.endsAt]).toEqual(['Practice', null]);
		expect(parseRaceControl(server, { SessionInfo: { Type: 0, Name: 'Booking' } }).session).toBe(
			'Booking'
		);
	});
});

describe('live helpers', () => {
	it('reads lap times in nanoseconds or milliseconds', () => {
		expect(lapMs(83_456_000_000)).toBe(83456);
		expect(lapMs(83_456)).toBe(83456);
		expect([lapMs(0), lapMs(undefined), lapMs(-5)]).toEqual([null, null, null]);
	});

	it('names the weather preset', () => {
		expect(weatherLabel('sol_02_few_clouds_type=16_time=0')).toBe('Few clouds');
		expect(weatherLabel('3_clear')).toBe('Clear');
		expect(weatherLabel('')).toBeNull();
	});

	it('takes only the Content Manager join link from the live timing page', () => {
		const html =
			'<a href="https://acstuff.ru/s/q:race/online/join?httpPort=8081&amp;ip=138.201.226.34" target="_blank">';
		expect(parseJoinLink(html)).toBe(
			'https://acstuff.ru/s/q:race/online/join?httpPort=8081&ip=138.201.226.34'
		);
		expect(parseJoinLink('<a href="https://evil.example/join?x=1">')).toBeNull();
		expect(
			parseJoinLink('<a href="https://acstuff.ru/s/q:race/online/join?ip=1&x=<script>">')
		).toBeNull();
	});

	it('marks a lap faster than the stored best as a new PB', () => {
		const d = (bestMs: number | null, storedBestMs: number | null) =>
			({ bestMs, context: { storedBestMs } }) as Parameters<typeof isNewBest>[0];
		expect(
			[d(60_000, 61_000), d(62_000, 61_000), d(60_000, null), d(null, 61_000)].map(isNewBest)
		).toEqual([true, false, false, false]);
	});

	it('tells session progress by laps or time, not for open practice', () => {
		const base = { laps: null, minutes: 30, startedAt: '2026-12-11T19:45:00Z', drivers: [] };
		expect(progress(base as unknown as LiveServer, now)).toBe(0.5);
		expect(progress({ ...base, minutes: 10080 } as unknown as LiveServer, now)).toBeNull();
		const laps = { laps: 10, drivers: [{ laps: 4 }, { laps: 3 }] };
		expect(progress(laps as unknown as LiveServer, now)).toBe(0.4);
	});
});

describe('liveOrder and timeLeft', () => {
	const s = (slug: string, drivers: number) =>
		({
			slug,
			name: slug,
			drivers: Array.from({ length: drivers }, () => ({ name: 'x', car: null }))
		}) as LiveServer;

	it('puts the busiest servers first', () => {
		expect(liveOrder([s('b', 0), s('a', 2), s('c', 5)]).map((x) => x.slug)).toEqual([
			'c',
			'a',
			'b'
		]);
	});

	it('says how long a session has left, but not for open practice that lasts days', () => {
		expect(timeLeft('2026-12-11T20:12:00Z', now)).toBe('12 min left');
		expect(timeLeft('2026-12-11T21:05:00Z', now)).toBe('1 h 5 min left');
		expect(timeLeft('2026-12-16T20:00:00Z', now)).toBeNull();
		expect(timeLeft(null, now)).toBeNull();
	});
});

describe('ordinal', () => {
	it('adds the right suffix', () => {
		expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual([
			'1st',
			'2nd',
			'3rd',
			'4th',
			'11th',
			'12th',
			'13th',
			'21st',
			'22nd',
			'103rd',
			'111th'
		]);
	});
});
