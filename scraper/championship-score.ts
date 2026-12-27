/**
 * Championships from Assetto Corsa Server Manager: reads a championship export
 * (GET /championship/<id>/export) and scores it the way Server Manager does, so the site shows
 * the same standings as the server's own championship page.
 *
 * Scoring (Server Manager's championships.go, plus the options its later versions added):
 * - Points go by position within the class, counting every result with a race time; a
 *   disqualified driver keeps their place but scores nothing.
 * - The second race of an event uses SecondRaceMultiplier; every event has a PointsMultiplier
 *   (0 = the event doesn't count).
 * - Extras: pole position (qualifying P1), fastest valid lap in the class, minus points for
 *   collisions and cuts. RequiredRaceTimePercentage: a driver must have raced at least that
 *   share of the winner's race time to score.
 * - Race weekends: every session scores, with its own points table.
 * - IgnoreXWorstEvents drops a driver's worst events (not those marked
 *   ExcludeFromIgnoredWorstEvents); championship penalty points are subtracted at the end.
 * - Ties: more wins, then more second places, and so on.
 */

import { codePoint } from './content-parse.ts';
import { own } from './own.ts';

// ---------------------------------------------------------------------------
// Export format (only the fields used here)
// ---------------------------------------------------------------------------

export type AcsmPoints = {
	Places: number[] | null;
	BestLap?: number;
	PolePosition?: number;
	MostLapsLed?: number;
	CollisionWithDriver?: number;
	CollisionWithEnv?: number;
	CutTrack?: number;
	SecondRaceMultiplier?: number;
	RequiredRaceTimePercentage?: number;
};

export type AcsmEntrant = {
	Name: string;
	Team: string;
	GUID: string;
	Model: string;
	Skin: string;
	RaceNumber: number;
	ClassID: string;
};

export type AcsmClass = {
	ID: string;
	Name: string;
	Entrants: Record<string, AcsmEntrant> | null;
	Points: AcsmPoints;
	AvailableCars: string[] | null;
	DriverPenalties: Record<string, number> | null;
	TeamPenalties: Record<string, number> | null;
	UIColor?: string;
};

export type AcsmDriver = {
	Guid: string;
	GuidsList?: string[] | null;
	Name: string;
	Team: string;
	ClassID?: string;
};

export type AcsmResults = {
	Type: string;
	TrackName: string;
	TrackConfig: string;
	Date: string;
	SessionFile: string;
	Cars: { CarId: number; Driver: AcsmDriver; Model: string }[] | null;
	Laps:
		| {
				CarId: number;
				DriverGuid: string;
				CarModel: string;
				ClassID?: string;
				LapTime: number;
				Cuts: number;
				Timestamp: number;
		  }[]
		| null;
	Result:
		| {
				DriverGuid: string;
				DriverName: string;
				CarModel: string;
				ClassID?: string;
				TotalTime: number;
				BestLap: number;
				NumLaps: number;
				Disqualified: boolean;
				GridPosition?: number;
		  }[]
		| null;
	Events: { Type: string; Driver: AcsmDriver }[] | null;
};

export type AcsmSession = {
	StartedTime: string;
	CompletedTime: string;
	Results: AcsmResults | null;
};

export type AcsmRaceWeekendSession = AcsmSession & {
	ID: string;
	RaceConfig: { Track: string; TrackLayout: string; Sessions: Record<string, unknown> | null };
	Points: Record<string, AcsmPoints> | null;
	ScheduledTime?: string;
};

export type AcsmEvent = {
	ID: string;
	Name: string;
	Scheduled: string;
	StartedTime: string;
	CompletedTime: string;
	RaceSetup: { Track: string; TrackLayout: string };
	PointsMultiplier?: number;
	ExcludeFromIgnoredWorstEvents?: boolean;
	Sessions: Record<string, AcsmSession> | null;
	RaceWeekendID?: string;
	RaceWeekend: { Name: string; Sessions: AcsmRaceWeekendSession[] | null } | null;
};

export type AcsmChampionship = {
	ID: string;
	Name: string;
	Updated: string;
	Info?: string;
	IgnoreXWorstEvents?: number;
	SpectatorCarEnabled?: boolean;
	SpectatorCar?: { GUID: string } | null;
	SpectatorCars?: { GUID: string }[] | null;
	Stats?: { Progress?: number };
	Classes: AcsmClass[] | null;
	Events: AcsmEvent[] | null;
};

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export type ClassRow = {
	class_id: string;
	name: string;
	color: string | null;
	sort_order: number;
	cars: string[];
	points: number[];
	points_fastest_lap: number;
	points_pole: number;
	second_race_multiplier: number;
	required_race_time_pct: number;
};

export type SessionRef = {
	/** PRACTICE, QUALIFY, RACE, RACEx2, or the session type of a race-weekend session. */
	key: string;
	type: string;
	label: string;
	file: string | null;
	completed_at: string | null;
	/** Whether the session scores points. */
	scores: boolean;
};

export type RoundRow = {
	round_number: number;
	manager_event_id: string;
	name: string;
	track_name: string;
	track_config: string;
	points_multiplier: number;
	drop_allowed: boolean;
	scheduled_at: string | null;
	completed_at: string | null;
	sessions: SessionRef[];
};

export type EntryRow = {
	class_id: string;
	driver_guid: string;
	driver_name: string;
	team_name: string | null;
	car_model: string | null;
	skin: string | null;
	race_number: number | null;
};

export type ResultRow = {
	round_number: number;
	session_key: string;
	session_file: string | null;
	class_id: string;
	driver_guid: string;
	driver_name: string;
	team_name: string | null;
	car_model: string | null;
	/** Place within the class. */
	position: number;
	grid_position: number | null;
	laps: number;
	total_time_ms: number;
	best_lap_ms: number | null;
	disqualified: boolean;
	/** Scored points (finished, enough race time, not disqualified). */
	classified: boolean;
	fastest_lap: boolean;
	pole: boolean;
	points: number;
};

export type StandingRow = {
	class_id: string;
	driver_guid: string;
	driver_name: string;
	team_name: string | null;
	standing: number;
	points: number;
	/** Points per round number, before dropping the worst rounds. */
	round_points: Record<string, number>;
	dropped_rounds: number[];
	penalty: number;
	starts: number;
	wins: number;
	podiums: number;
	best_finish: number | null;
};

export type TeamStandingRow = {
	class_id: string;
	team_name: string;
	standing: number;
	points: number;
	penalty: number;
	drivers: number;
	wins: number;
	podiums: number;
};

export type ScoredChampionship = {
	manager_id: string;
	name: string;
	updated_at: string | null;
	ignore_worst_rounds: number;
	progress: number;
	classes: ClassRow[];
	rounds: RoundRow[];
	entries: EntryRow[];
	results: ResultRow[];
	standings: StandingRow[];
	teams: TeamStandingRow[];
};

// ---------------------------------------------------------------------------

const ZERO_TIME = '0001-01-01';
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

function time(value: string | null | undefined): string | null {
	return value && !value.startsWith(ZERO_TIME) ? value : null;
}

const SESSION_LABEL: Record<string, string> = {
	BOOK: 'Booking',
	PRACTICE: 'Practice',
	QUALIFY: 'Qualifying',
	RACE: 'Race',
	RACEx2: 'Race 2'
};
/** Order of a classic event's sessions. */
const SESSION_ORDER = ['BOOK', 'PRACTICE', 'QUALIFY', 'RACE', 'RACEx2'];

/** HTML entities Server Manager leaves in names ("Group C 80&#39;s"). */
export function decodeEntities(s: string): string {
	return s
		.replace(/&#(\d+);/g, (m, n: string) => codePoint(Number(n)) ?? m)
		.replace(/&#x([0-9a-f]+);/gi, (m, n: string) => codePoint(parseInt(n, 16)) ?? m)
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');
}

function clean(s: string | null | undefined): string {
	return decodeEntities(s ?? '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** A scoring session inside one round. */
type ScoringSession = {
	ref: SessionRef;
	results: AcsmResults;
	/** Points per class (race weekends); null: the class's own points. */
	points: Record<string, AcsmPoints> | null;
	kind: 'race' | 'second-race' | 'pole';
};

type Round = RoundRow & {
	scoring: ScoringSession[];
	/** Results to look drivers' cars up in, most relevant first. */
	lookup: AcsmResults[];
};

/** Where Server Manager looks for a driver's car within an event. */
const LOOKUP_ORDER = ['RACEx2', 'RACE', 'QUALIFY', 'PRACTICE', 'BOOK'];

function roundsOf(c: AcsmChampionship): Round[] {
	const rounds: Round[] = [];
	for (const e of c.Events ?? []) {
		const isWeekend = !!e.RaceWeekendID && e.RaceWeekendID !== NIL_UUID;
		const sessions: SessionRef[] = [];
		const scoring: ScoringSession[] = [];
		const lookup: AcsmResults[] = [];
		let track = e.RaceSetup.Track;
		let layout = e.RaceSetup.TrackLayout;

		if (isWeekend) {
			// Every race-weekend session scores, with its own points table.
			for (const s of e.RaceWeekend?.Sessions ?? []) {
				const type = s.Results?.Type ?? Object.keys(s.RaceConfig.Sessions ?? {})[0] ?? 'RACE';
				const ref: SessionRef = {
					key: s.ID,
					type,
					label: own(SESSION_LABEL, type) ?? type,
					file: s.Results?.SessionFile ?? null,
					completed_at: time(s.CompletedTime),
					scores: true
				};
				sessions.push(ref);
				track = s.RaceConfig.Track || track;
				layout = s.RaceConfig.TrackLayout || layout;
				if (s.Results && ref.completed_at) {
					scoring.push({ ref, results: s.Results, points: s.Points ?? {}, kind: 'race' });
					lookup.unshift(s.Results);
				}
			}
		} else {
			const keys = Object.keys(e.Sessions ?? {}).sort(
				(a, b) => SESSION_ORDER.indexOf(a) - SESSION_ORDER.indexOf(b)
			);
			for (const key of keys) {
				const s = e.Sessions![key]!;
				const ref: SessionRef = {
					key,
					type: s.Results?.Type ?? key.replace('x2', ''),
					label: own(SESSION_LABEL, key) ?? key,
					file: s.Results?.SessionFile ?? null,
					completed_at: time(s.CompletedTime),
					scores: key === 'RACE' || key === 'RACEx2'
				};
				sessions.push(ref);
				if (!s.Results || !ref.completed_at) continue;
				if (key === 'RACE' || key === 'RACEx2' || key === 'QUALIFY')
					scoring.push({
						ref,
						results: s.Results,
						points: null,
						kind: key === 'QUALIFY' ? 'pole' : key === 'RACEx2' ? 'second-race' : 'race'
					});
			}
			for (const key of LOOKUP_ORDER) {
				const r = e.Sessions?.[key]?.Results;
				if (r) lookup.push(r);
			}
		}

		rounds.push({
			round_number: rounds.length + 1, // Server Manager lists events in the order they were set up
			manager_event_id: e.ID,
			name: clean(isWeekend ? e.RaceWeekend?.Name || e.Name : e.Name),
			track_name: track,
			track_config: layout,
			points_multiplier: e.PointsMultiplier ?? 1,
			drop_allowed: !e.ExcludeFromIgnoredWorstEvents,
			scheduled_at: time(e.Scheduled),
			completed_at: time(e.CompletedTime) ?? maxTime(sessions.map((s) => s.completed_at)),
			sessions,
			scoring,
			lookup
		});
	}
	return rounds;
}

function maxTime(values: (string | null)[]): string | null {
	const set = values.filter((v): v is string => !!v);
	return set.length ? set.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b)) : null;
}

/** The class a result belongs to: its ClassID, else the class running its car. */
function classFor(
	classes: AcsmClass[],
	classId: string | undefined,
	model: string
): AcsmClass | null {
	return (
		classes.find((c) => c.ID === classId) ??
		classes.find((c) => (c.AvailableCars ?? []).includes(model)) ??
		(classes.length === 1 ? classes[0]! : null)
	);
}

/** A Steam id, or several joined by ";" for a car shared in a driver swap. */
const DRIVER_ID = /^\d{17}(;\d{17})*$/;

/**
 * The driver of each car in a session, by Steam id (and by the joined ids of a shared car).
 * A driver with several cars (reconnects) gets the one they drove last.
 */
function carsOf(results: AcsmResults): Map<string, AcsmDriver> {
	const lastLap = new Map<number, number>();
	for (const l of results.Laps ?? [])
		lastLap.set(l.CarId, Math.max(lastLap.get(l.CarId) ?? 0, l.Timestamp));
	const cars = [...(results.Cars ?? [])].sort(
		(a, b) => (lastLap.get(b.CarId) ?? 0) - (lastLap.get(a.CarId) ?? 0)
	);
	const out = new Map<string, AcsmDriver>();
	for (const car of cars) {
		// Results name a shared car by its drivers' ids, sorted and joined with ";".
		const ids = [car.Driver.Guid, [...(car.Driver.GuidsList ?? [])].sort().join(';')];
		for (const id of ids) if (id && !out.has(id)) out.set(id, car.Driver);
	}
	return out;
}

function countCrashes(results: AcsmResults, guid: string, type: string): number {
	return (results.Events ?? []).filter((e) => e.Type === type && e.Driver.Guid === guid).length;
}

function countCuts(results: AcsmResults, guid: string): number {
	return (results.Laps ?? []).filter((l) => l.DriverGuid === guid).reduce((s, l) => s + l.Cuts, 0);
}

/** Points that aren't tied to a race result (pole position). */
type Bonus = { round: number; classId: string; guid: string; points: number; team: string | null };

export function scoreChampionship(c: AcsmChampionship): ScoredChampionship {
	const classes = c.Classes ?? [];
	const spectators = new Set(
		c.SpectatorCarEnabled
			? [c.SpectatorCar?.GUID, ...(c.SpectatorCars ?? []).map((s) => s.GUID)].filter(
					(g): g is string => !!g
				)
			: []
	);
	const rounds = roundsOf(c);

	// Entrants: who is entered, with which team, car and number.
	const entries: EntryRow[] = [];
	const entrantOf = new Map<string, EntryRow>();
	for (const cls of classes)
		for (const e of Object.values(cls.Entrants ?? {})) {
			if (!/^\d{17}$/.test(e.GUID) || entrantOf.has(e.GUID)) continue;
			const row: EntryRow = {
				class_id: cls.ID,
				driver_guid: e.GUID,
				driver_name: clean(e.Name) || e.GUID,
				team_name: clean(e.Team) || null,
				car_model: e.Model || null,
				skin: e.Skin || null,
				race_number: e.RaceNumber > 0 ? e.RaceNumber : null
			};
			entries.push(row);
			entrantOf.set(e.GUID, row);
		}

	const results: ResultRow[] = [];
	const bonuses: Bonus[] = [];

	for (const round of rounds) {
		for (const s of round.scoring) {
			const res = s.results;
			const cars = carsOf(res);
			for (const cls of classes) {
				const pts: AcsmPoints | undefined = s.points ? own(s.points, cls.ID) : cls.Points;
				if (!pts) continue;
				const inClass = (res.Result ?? []).filter(
					(r) =>
						classFor(classes, r.ClassID, r.CarModel)?.ID === cls.ID &&
						r.TotalTime > 0 &&
						!spectators.has(r.DriverGuid) &&
						DRIVER_ID.test(r.DriverGuid)
				);
				if (!inClass.length) continue;

				if (s.kind === 'pole') {
					const p = inClass[0]!;
					const points = (pts.PolePosition ?? 0) * round.points_multiplier;
					bonuses.push({
						round: round.round_number,
						classId: cls.ID,
						guid: p.DriverGuid,
						points,
						team: clean(cars.get(p.DriverGuid)?.Team) || null
					});
					continue;
				}

				const mult =
					round.points_multiplier *
					(s.kind === 'second-race' ? (pts.SecondRaceMultiplier ?? 1) : 1);
				const places = pts.Places ?? [];

				// Fastest valid lap in the class.
				let fastest: { guid: string; time: number } | null = null;
				for (const l of res.Laps ?? []) {
					if (l.Cuts > 0 || l.LapTime <= 0) continue;
					if (classFor(classes, l.ClassID, l.CarModel)?.ID !== cls.ID) continue;
					if (!fastest || l.LapTime < fastest.time)
						fastest = { guid: l.DriverGuid, time: l.LapTime };
				}
				const winnerTime = inClass[0]!.TotalTime;
				const required = (pts.RequiredRaceTimePercentage ?? 0) / 100;

				inClass.forEach((r, pos) => {
					const classified = !r.Disqualified && (!required || r.TotalTime >= winnerTime * required);
					const isFastest = fastest?.guid === r.DriverGuid;
					let points = 0;
					if (classified) {
						points += (places[pos] ?? 0) * mult;
						if (isFastest) points += (pts.BestLap ?? 0) * mult;
						points -=
							(pts.CollisionWithDriver ?? 0) *
							countCrashes(res, r.DriverGuid, 'COLLISION_WITH_CAR') *
							mult;
						points -=
							(pts.CollisionWithEnv ?? 0) *
							countCrashes(res, r.DriverGuid, 'COLLISION_WITH_ENV') *
							mult;
						points -= (pts.CutTrack ?? 0) * countCuts(res, r.DriverGuid) * mult;
					}
					const car = cars.get(r.DriverGuid);
					results.push({
						round_number: round.round_number,
						session_key: s.ref.key,
						session_file: s.ref.file,
						class_id: cls.ID,
						driver_guid: r.DriverGuid,
						driver_name:
							clean(car?.Name) ||
							clean(r.DriverName) ||
							entrantOf.get(r.DriverGuid)?.driver_name ||
							r.DriverGuid,
						// The team in this session's results, as Server Manager counts it.
						team_name: clean(car?.Team) || null,
						car_model: r.CarModel || null,
						position: pos + 1,
						grid_position: r.GridPosition && r.GridPosition > 0 ? r.GridPosition : null,
						laps:
							r.NumLaps > 0
								? r.NumLaps
								: (res.Laps ?? []).filter((l) => l.DriverGuid === r.DriverGuid).length,
						total_time_ms: r.TotalTime,
						best_lap_ms: r.BestLap > 0 && r.BestLap < 999_999_999 ? r.BestLap : null,
						disqualified: r.Disqualified,
						classified,
						fastest_lap: isFastest,
						pole: false,
						points: round2(points)
					});
				});
			}
		}
	}
	for (const b of bonuses)
		for (const r of results)
			if (r.round_number === b.round && r.class_id === b.classId && r.driver_guid === b.guid)
				r.pole = true;

	const completedAt = (round: number) => {
		const t = rounds[round - 1]?.completed_at;
		return t ? Date.parse(t) : round;
	};
	const isRace = (r: ResultRow) =>
		rounds[r.round_number - 1]?.sessions.find((s) => s.key === r.session_key)?.type === 'RACE';

	const standings: StandingRow[] = [];
	const teams: TeamStandingRow[] = [];

	for (const cls of classes) {
		const mine = results.filter((r) => r.class_id === cls.ID);
		const myBonuses = bonuses.filter((b) => b.classId === cls.ID);
		const drivers = new Set([...mine.map((r) => r.driver_guid), ...myBonuses.map((b) => b.guid)]);

		// ---- Drivers
		const rows: StandingRow[] = [];
		const droppedOf = new Map<string, number[]>();
		for (const guid of drivers) {
			const own = mine.filter((r) => r.driver_guid === guid);
			const ownBonus = myBonuses.filter((b) => b.guid === guid);
			const byRound = new Map<number, number>();
			// Only classified finishes count: a driver without one isn't in Server Manager's table.
			for (const r of own)
				if (r.classified)
					byRound.set(r.round_number, (byRound.get(r.round_number) ?? 0) + r.points);
			// Pole counts even when it scores nothing (Server Manager credits it all the same).
			for (const b of ownBonus) byRound.set(b.round, (byRound.get(b.round) ?? 0) + b.points);
			if (!byRound.size) continue;

			// Name: the car in the latest round the driver scored in (RACEx2, RACE, … first).
			const latest = [...byRound.keys()].sort((a, b) => completedAt(b) - completedAt(a))[0]!;
			let name: string | null = null;
			for (const res of rounds[latest - 1]!.lookup) {
				const car = carsOf(res).get(guid);
				if (car) {
					name = clean(car.Name) || null;
					break;
				}
			}
			name ??= own[own.length - 1]?.driver_name ?? entrantOf.get(guid)?.driver_name ?? guid;

			// Team: the one they raced for most (the later one on a tie).
			const races = own.filter(isRace);
			const teamRounds = new Map<string, number[]>();
			for (const r of races)
				if (r.team_name)
					teamRounds.set(r.team_name, [...(teamRounds.get(r.team_name) ?? []), r.round_number]);
			const team =
				[...teamRounds].sort(
					(a, b) => b[1].length - a[1].length || Math.max(...b[1]) - Math.max(...a[1])
				)[0]?.[0] ?? null;

			const dropped = worstRounds(byRound, rounds, c.IgnoreXWorstEvents ?? 0);
			droppedOf.set(guid, dropped);
			const total = [...byRound].reduce((s, [n, p]) => s + (dropped.includes(n) ? 0 : p), 0);
			const penalty = cls.DriverPenalties?.[guid] ?? 0;
			const finishes = races.filter((r) => r.classified).map((r) => r.position);
			rows.push({
				class_id: cls.ID,
				driver_guid: guid,
				driver_name: name,
				team_name: team,
				standing: 0,
				points: round2(total - penalty),
				round_points: Object.fromEntries([...byRound].map(([n, p]) => [String(n), round2(p)])),
				dropped_rounds: dropped,
				penalty,
				starts: races.length,
				wins: finishes.filter((p) => p === 1).length,
				podiums: finishes.filter((p) => p <= 3).length,
				best_finish: finishes.length ? Math.min(...finishes) : null
			});
		}
		const positionsOf = (guid: string) =>
			mine.filter((r) => r.driver_guid === guid && isRace(r)).map((r) => r.position);
		// Full ties: Server Manager's order is random; here whoever scored first comes first.
		const firstScored = (r: StandingRow) =>
			Math.min(...Object.keys(r.round_points).map((n) => completedAt(Number(n))));
		rankBy(
			rows,
			(r) => r.points,
			(r) => positionsOf(r.driver_guid),
			(a, b) => firstScored(a) - firstScored(b) || a.driver_name.localeCompare(b.driver_name),
			(r, place) => (r.standing = place)
		);
		standings.push(...rows);

		// ---- Teams: each race's points go to the team the driver raced for in it, without the
		// driver's dropped rounds.
		const byTeam = new Map<string, { points: number; drivers: Set<string> }>();
		const credit = (team: string | null, guid: string, round: number, points: number) => {
			if (!team || droppedOf.get(guid)?.includes(round)) return;
			const t = byTeam.get(team) ?? { points: 0, drivers: new Set<string>() };
			t.points += points;
			t.drivers.add(guid);
			byTeam.set(team, t);
		};
		for (const r of mine)
			if (r.classified) credit(r.team_name, r.driver_guid, r.round_number, r.points);
		for (const b of myBonuses) credit(b.team, b.guid, b.round, b.points);
		const teamRows = [...byTeam].map(([name, t]) => {
			const penalty = cls.TeamPenalties?.[name] ?? 0;
			const raced = mine.filter((r) => r.team_name === name && isRace(r));
			const finishes = raced.filter((r) => r.classified);
			return {
				row: {
					class_id: cls.ID,
					team_name: name,
					standing: 0,
					points: round2(t.points - penalty),
					penalty,
					drivers: t.drivers.size,
					wins: finishes.filter((r) => r.position === 1).length,
					podiums: finishes.filter((r) => r.position <= 3).length
				},
				positions: raced.map((r) => r.position)
			};
		});
		rankBy(
			teamRows,
			(r) => r.row.points,
			(r) => r.positions,
			(a, b) => a.row.team_name.localeCompare(b.row.team_name),
			(r, place) => (r.row.standing = place)
		);
		teams.push(...teamRows.map((r) => r.row));
	}

	return {
		manager_id: c.ID,
		name: clean(c.Name),
		updated_at: time(c.Updated),
		ignore_worst_rounds: c.IgnoreXWorstEvents ?? 0,
		progress: c.Stats?.Progress ?? 0,
		classes: classes.map((cls, i) => {
			const places = cls.Points.Places ?? [];
			return {
				class_id: cls.ID,
				name: clean(cls.Name),
				color: cls.UIColor || null,
				sort_order: i,
				cars: cls.AvailableCars ?? [],
				points: places.slice(0, places.findLastIndex((p) => p !== 0) + 1),
				points_fastest_lap: cls.Points.BestLap ?? 0,
				points_pole: cls.Points.PolePosition ?? 0,
				second_race_multiplier: cls.Points.SecondRaceMultiplier ?? 1,
				required_race_time_pct: cls.Points.RequiredRaceTimePercentage ?? 0
			};
		}),
		rounds: rounds.map((r): RoundRow => ({
			round_number: r.round_number,
			manager_event_id: r.manager_event_id,
			name: r.name,
			track_name: r.track_name,
			track_config: r.track_config,
			points_multiplier: r.points_multiplier,
			drop_allowed: r.drop_allowed,
			scheduled_at: r.scheduled_at,
			completed_at: r.completed_at,
			sessions: r.sessions
		})),
		entries,
		results,
		standings,
		teams
	};
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

/**
 * The rounds a driver drops: their lowest-scoring completed rounds that may be dropped
 * (a round they missed counts as 0 and is dropped first).
 */
function worstRounds(byRound: Map<number, number>, rounds: RoundRow[], n: number): number[] {
	if (n <= 0) return [];
	return rounds
		.filter((r) => r.completed_at && r.drop_allowed)
		.map((r) => ({ round: r.round_number, points: byRound.get(r.round_number) ?? 0 }))
		.sort((a, b) => a.points - b.points || b.round - a.round)
		.slice(0, n)
		.filter((c) => byRound.has(c.round))
		.map((c) => c.round)
		.sort((a, b) => a - b);
}

/**
 * Sorts by points, then by count of P1s, P2s, …, then by `tie`, and numbers the places 1, 2, 3…
 * (Server Manager gives every row its own place, even on a full tie).
 */
function rankBy<T>(
	rows: T[],
	points: (r: T) => number,
	positions: (r: T) => number[],
	tie: (a: T, b: T) => number,
	setPlace: (r: T, place: number) => void
) {
	const counts = new Map<T, number[]>();
	for (const r of rows) {
		const c: number[] = [];
		for (const p of positions(r)) c[p] = (c[p] ?? 0) + 1;
		counts.set(r, c);
	}
	const cmp = (a: T, b: T) => {
		const d = points(b) - points(a);
		if (d) return d;
		const ca = counts.get(a)!;
		const cb = counts.get(b)!;
		for (let i = 1; i < Math.max(ca.length, cb.length); i++) {
			const x = (cb[i] ?? 0) - (ca[i] ?? 0);
			if (x) return x;
		}
		return 0;
	};
	rows.sort((a, b) => cmp(a, b) || tie(a, b));
	rows.forEach((r, i) => setPlace(r, i + 1));
}
