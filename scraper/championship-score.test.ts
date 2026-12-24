import { describe, expect, it } from 'vitest';
import { parseChampionshipList, parseOfficialStandings } from './championship-html.ts';
import {
	decodeEntities,
	scoreChampionship,
	type AcsmChampionship,
	type AcsmEvent,
	type AcsmResults
} from './championship-score.ts';

const A = '76561198000000001';
const B = '76561198000000002';
const C = '76561198000000003';
const D = '76561198000000004';
const CLASS = 'class-1';
const names: Record<string, string> = { [A]: 'Alice', [B]: 'Bob', [C]: 'Cleo', [D]: 'Dan' };
const teams: Record<string, string> = { [A]: 'Red', [B]: 'Blue', [C]: 'Red', [D]: '' };

type Finish = { guid: string; time: number; dq?: boolean; lap?: number };

function results(type: string, file: string, finishes: Finish[]): AcsmResults {
	return {
		Type: type,
		TrackName: 'monza',
		TrackConfig: '',
		Date: '2026-01-01T20:00:00Z',
		SessionFile: file,
		Cars: finishes.map((f, i) => ({
			CarId: i,
			Model: 'car',
			Driver: { Guid: f.guid, Name: names[f.guid] ?? f.guid, Team: teams[f.guid] ?? '' }
		})),
		Laps: finishes.map((f, i) => ({
			CarId: i,
			DriverGuid: f.guid,
			CarModel: 'car',
			ClassID: CLASS,
			LapTime: f.lap ?? 90_000 + i,
			Cuts: 0,
			Timestamp: 100 + i
		})),
		Result: finishes.map((f) => ({
			DriverGuid: f.guid,
			DriverName: names[f.guid] ?? f.guid,
			CarModel: 'car',
			ClassID: CLASS,
			TotalTime: f.time,
			BestLap: 90_000,
			NumLaps: 10,
			Disqualified: !!f.dq
		})),
		Events: []
	};
}

function event(
	n: number,
	sessions: Record<string, AcsmResults>,
	extra: Partial<AcsmEvent> = {}
): AcsmEvent {
	const done = `2026-01-0${n}T21:00:00Z`;
	return {
		ID: `event-${n}`,
		Name: `Round ${n}`,
		Scheduled: '0001-01-01T00:00:00Z',
		StartedTime: done,
		CompletedTime: done,
		RaceSetup: { Track: 'monza', TrackLayout: '' },
		PointsMultiplier: 1,
		Sessions: Object.fromEntries(
			Object.entries(sessions).map(([k, r]) => [
				k,
				{ StartedTime: done, CompletedTime: done, Results: r }
			])
		),
		RaceWeekend: null,
		...extra
	};
}

function championship(
	events: AcsmEvent[],
	extra: Partial<AcsmChampionship> = {}
): AcsmChampionship {
	return {
		ID: 'champ-1',
		Name: 'Test &amp; Cup',
		Updated: '2026-01-10T00:00:00Z',
		IgnoreXWorstEvents: 0,
		Classes: [
			{
				ID: CLASS,
				Name: '',
				Entrants: {
					CAR_0: {
						Name: 'Alice',
						Team: 'Red',
						GUID: A,
						Model: 'car',
						Skin: 's',
						RaceNumber: 7,
						ClassID: CLASS
					}
				},
				Points: { Places: [10, 6, 4, 2], SecondRaceMultiplier: 0.5, BestLap: 1 },
				AvailableCars: ['car'],
				DriverPenalties: null,
				TeamPenalties: null
			}
		],
		Events: events,
		...extra
	};
}

const pts = (s: ReturnType<typeof scoreChampionship>) =>
	Object.fromEntries(s.standings.map((r) => [r.driver_name, r.points]));

describe('scoreChampionship', () => {
	it('scores places, second races and the fastest lap', () => {
		const s = scoreChampionship(
			championship([
				event(1, {
					RACE: results('RACE', 'r1', [
						{ guid: A, time: 1000 },
						{ guid: B, time: 1001, lap: 80_000 },
						{ guid: C, time: 1002 }
					]),
					RACEx2: results('RACE', 'r1b', [
						{ guid: C, time: 1000 },
						{ guid: A, time: 1001 }
					])
				})
			])
		);
		// Race 1: A 10, B 6 + 1 (fastest), C 4. Race 2 at ×0.5: C 5 (+0.5 fastest), A 3.
		expect(pts(s)).toEqual({ Alice: 13, Bob: 7, Cleo: 9.5 });
		expect(s.standings.map((r) => r.driver_name)).toEqual(['Alice', 'Cleo', 'Bob']);
		expect(s.name).toBe('Test & Cup');
		expect(s.rounds[0]!.sessions.map((x) => x.key)).toEqual(['RACE', 'RACEx2']);
		expect(s.entries).toEqual([
			expect.objectContaining({ driver_guid: A, team_name: 'Red', race_number: 7 })
		]);
	});

	it('keeps a disqualified driver in place without points', () => {
		const s = scoreChampionship(
			championship([
				event(1, {
					RACE: results('RACE', 'r1', [
						{ guid: A, time: 1000, dq: true },
						{ guid: B, time: 1001 },
						{ guid: C, time: 0 } // never started: no place
					])
				})
			])
		);
		const bob = s.results.find((r) => r.driver_guid === B)!;
		expect(bob.position).toBe(2);
		expect(bob.points).toBe(6);
		expect(s.standings.map((r) => r.driver_name)).toEqual(['Bob']);
	});

	it('needs the minimum race time to score', () => {
		const c = championship([
			event(1, {
				RACE: results('RACE', 'r1', [
					{ guid: A, time: 1000 },
					{ guid: B, time: 500 }
				])
			})
		]);
		c.Classes![0]!.Points.RequiredRaceTimePercentage = 75;
		const s = scoreChampionship(c);
		expect(s.results.find((r) => r.driver_guid === B)?.classified).toBe(false);
		expect(pts(s)).toEqual({ Alice: 11 }); // win + fastest lap
	});

	it('applies round multipliers, dropped rounds and penalties', () => {
		const race = (first: string, second: string) => ({
			RACE: results('RACE', `r-${first}`, [
				{ guid: first, time: 1000 },
				{ guid: second, time: 1001 }
			])
		});
		const c = championship(
			[
				event(1, race(A, B)),
				event(2, race(B, A), { PointsMultiplier: 2 }),
				event(3, race(A, B), { PointsMultiplier: 0 })
			],
			{ IgnoreXWorstEvents: 1 }
		);
		c.Classes![0]!.Points.BestLap = 0;
		c.Classes![0]!.DriverPenalties = { [B]: 3 };
		const s = scoreChampionship(c);
		const alice = s.standings.find((r) => r.driver_guid === A)!;
		const bob = s.standings.find((r) => r.driver_guid === B)!;
		// Alice: 10, 12, 0 → drops round 3 (0) → 22. Bob: 6, 20, 0 → drops round 3 → 26 − 3.
		expect(alice.round_points).toEqual({ '1': 10, '2': 12, '3': 0 });
		expect(alice.dropped_rounds).toEqual([3]);
		expect(alice.points).toBe(22);
		expect(bob.points).toBe(23);
		expect(bob.penalty).toBe(3);
		expect(s.standings[0]!.driver_guid).toBe(B);
	});

	it('breaks ties on wins and counts teams per race', () => {
		const s = scoreChampionship(
			championship([
				event(1, {
					RACE: results('RACE', 'r1', [
						{ guid: B, time: 1000 },
						{ guid: A, time: 1001 },
						{ guid: C, time: 1002 }
					])
				}),
				event(2, {
					RACE: results('RACE', 'r2', [
						{ guid: C, time: 1000 },
						{ guid: A, time: 1001 },
						{ guid: B, time: 1002 }
					])
				})
			])
		);
		// Bob and Cleo both 10 + 4 (+1 fastest lap each); Alice 6 + 6.
		const top = s.standings.slice(0, 2).map((r) => r.points);
		expect(top[0]).toBe(top[1]);
		expect(s.teams.map((t) => [t.team_name, t.points])).toEqual([
			['Red', 12 + 4 + 11],
			['Blue', 15]
		]);
	});

	it('scores cars shared in a driver swap', () => {
		const shared = `${A};${D}`;
		const r = results('RACE', 'r1', [
			{ guid: shared, time: 1000 },
			{ guid: B, time: 1001 }
		]);
		r.Cars![0]!.Driver = { Guid: D, GuidsList: [D, A], Name: 'Team Car', Team: 'Red' };
		const s = scoreChampionship(championship([event(1, { RACE: r })]));
		const car = s.standings.find((x) => x.driver_guid === shared)!;
		expect(car.driver_name).toBe('Team Car');
		expect(car.team_name).toBe('Red');
	});
});

describe('Server Manager pages', () => {
	it('reads the championship list', () => {
		const html = `<tr>
			<td><a href="/championship/73f7c9ab-3f4d-414f-8ee2-9cd9f1ebe647">Group C 80&#39;s</a></td>
			<td>100%</td><td>6</td><td>1</td><td>24</td></tr>`;
		expect(parseChampionshipList(html)).toEqual([
			{
				id: '73f7c9ab-3f4d-414f-8ee2-9cd9f1ebe647',
				name: "Group C 80's",
				progress: 100,
				events: 6,
				classes: 1,
				entrants: 24
			}
		]);
	});

	it('reads the standings tables', () => {
		const html = `<div class="tab-pane" id="drivers" role="tabpanel"><table><tbody>
			<tr><td rowspan="2">Pro</td><td>1</td><td>Alice</td><td>Red</td><td><span>25</span></td></tr>
			<tr><td>2</td><td>Bob</td><td></td><td>18</td></tr>
			</tbody></table></div>
			<div class="tab-pane" id="teams" role="tabpanel"><table><tbody>
			<tr><td>1</td><td>Red</td><td>25</td></tr></tbody></table></div>`;
		expect(parseOfficialStandings(html)).toEqual({
			drivers: [
				{ className: 'Pro', position: 1, name: 'Alice', points: 25 },
				{ className: 'Pro', position: 2, name: 'Bob', points: 18 }
			],
			teams: [{ className: null, position: 1, name: 'Red', points: 25 }]
		});
	});

	it('decodes entities', () => {
		expect(decodeEntities('A &amp; B &#39;s &quot;x&quot;')).toBe('A & B \'s "x"');
	});
});

describe('keys from the export are looked up as own keys only', () => {
	it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'])(
		'labels a classic session called %j with its own name',
		(key) => {
			const s = scoreChampionship(
				championship([event(1, { [key]: results('PRACTICE', 'p1', [{ guid: A, time: 1 }]) })])
			);
			const ref = s.rounds[0]!.sessions.find((x) => x.key === key);
			expect(ref?.label).toBe(key);
			expect(typeof ref?.label).toBe('string');
		}
	);

	it('still labels the known sessions', () => {
		const s = scoreChampionship(
			championship([
				event(1, {
					QUALIFY: results('QUALIFY', 'q1', [{ guid: A, time: 1 }]),
					RACE: results('RACE', 'r1', [{ guid: A, time: 1 }])
				})
			])
		);
		expect(s.rounds[0]!.sessions.map((x) => x.label)).toEqual(['Qualifying', 'Race']);
	});

	function weekend(classId: string, points: Record<string, unknown>, type = 'RACE') {
		const done = '2026-01-01T21:00:00Z';
		const c = championship([
			event(
				1,
				{},
				{
					Sessions: null,
					RaceWeekendID: 'weekend-1',
					RaceWeekend: {
						Name: 'Weekend',
						Sessions: [
							{
								ID: 'ws-1',
								StartedTime: done,
								CompletedTime: done,
								RaceConfig: { Track: 'monza', TrackLayout: '', Sessions: { [type]: {} } },
								Points: points as never,
								Results: {
									...results(type, 'w1', [
										{ guid: A, time: 1000 },
										{ guid: B, time: 1001 }
									]),
									Type: type
								}
							}
						]
					}
				}
			)
		]);
		c.Classes![0]!.ID = classId;
		for (const r of c.Events![0]!.RaceWeekend!.Sessions![0]!.Results!.Result!) r.ClassID = classId;
		return c;
	}

	it('scores a race-weekend class with its own points table', () => {
		const s = scoreChampionship(weekend(CLASS, { [CLASS]: { Places: [25, 18] } }));
		expect(pts(s)).toEqual({ Alice: 25, Bob: 18 });
	});

	it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
		'does not take an inherited member as the points of class %j',
		(classId) => {
			const s = scoreChampionship(weekend(classId, {}));
			expect(s.results).toEqual([]);
		}
	);

	it.each(['constructor', 'toString', 'valueOf'])(
		'labels a race-weekend session of type %j with its own name',
		(type) => {
			const s = scoreChampionship(weekend(CLASS, { [CLASS]: { Places: [1] } }, type));
			expect(s.rounds[0]!.sessions[0]!.label).toBe(type);
		}
	);
});

describe('decodeEntities', () => {
	it('decodes decimal and hex entities', () => {
		expect(decodeEntities('80&#39;s &#x41;&#X42; &amp;')).toBe("80's AB &");
	});

	it('leaves out-of-range entities as they are instead of throwing', () => {
		expect(decodeEntities('a&#99999999;b')).toBe('a&#99999999;b');
		expect(decodeEntities('a&#x110000;b')).toBe('a&#x110000;b');
		expect(decodeEntities('a&#xFFFFFFFFFFFF;b')).toBe('a&#xFFFFFFFFFFFF;b');
		expect(decodeEntities('&#1114111;')).toBe(String.fromCodePoint(0x10ffff));
	});
});
