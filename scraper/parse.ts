import { consistencyByDriver } from '../src/lib/consistency.ts';
import { httpUrlFrom } from '../src/lib/safe-url.ts';
import type { RawDriver, RawSession } from './types.ts';

/** Columns of public.sessions that come from the file. */
export interface SessionRow {
	file_name: string;
	format_version: number;
	type: string;
	variant: string | null;
	date: Date;
	track_name: string;
	track_config: string;
	event_name: string;
	championship_id: string | null;
	race_weekend_id: string | null;
	session_config: string | null; // JSON text
	car_count: number;
	driver_count: number;
	lap_count: number;
	event_count: number;
	leader_guid: string | null;
	leader_name: string | null;
}

export interface CarRow {
	idx: number;
	car_id: number;
	model: string;
	skin: string | null;
	ballast_kg: number | null;
	restrictor: number | null;
	class_id: string | null;
	min_ping: number | null;
	max_ping: number | null;
	driver_guid: string | null;
	driver_name: string | null;
	driver_nation: string | null;
	driver_team: string | null;
	driver_guids: string[] | null;
}

export interface ResultRow {
	position: number;
	car_id: number | null;
	driver_guid: string | null;
	driver_name: string | null;
	car_model: string | null;
	best_lap_ms: number | null;
	total_time_ms: number | null;
	num_laps: number;
	grid_position: number | null;
	has_penalty: boolean;
	penalty_time_ms: number;
	lap_penalty: number;
	disqualified: boolean;
	ballast_kg: number | null;
	restrictor: number | null;
	class_id: string | null;
	/** Race consistency in percent as simresults.net shows it; null when it has none. */
	consistency_pct: number | null;
}

export interface LapRow {
	idx: number;
	lap_number: number;
	car_id: number | null;
	driver_guid: string | null;
	driver_name: string | null;
	car_model: string | null;
	lap_time_ms: number;
	sectors_ms: number[] | null;
	cuts: number;
	tyre: string | null;
	ballast_kg: number | null;
	restrictor: number | null;
	class_id: string | null;
	contributed_to_fastest_lap: boolean | null;
	timestamp_raw: number | null;
	completed_at: Date | null;
	ambient_temp: number | null;
	road_temp: number | null;
	grip: number | null;
	wind_speed: number | null;
	wind_direction: number | null;
	rain_intensity: number | null;
	rain_wetness: number | null;
	rain_water: number | null;
	speed_trap_hits: string | null; // JSON text
}

export interface EventRow {
	idx: number;
	type: string;
	car_id: number | null;
	driver_guid: string | null;
	driver_name: string | null;
	other_car_id: number | null;
	other_driver_guid: string | null;
	other_driver_name: string | null;
	impact_speed: number | null;
	world_x: number | null;
	world_y: number | null;
	world_z: number | null;
	rel_x: number | null;
	rel_y: number | null;
	rel_z: number | null;
	after_session_end: boolean | null;
	replay_url: string | null;
	timestamp_raw: number | null;
	occurred_at: Date | null;
}

export interface PenaltyRow {
	idx: number;
	car_id: number | null;
	driver_guid: string | null;
	driver_name: string | null;
	given_on_lap: number | null;
	given_at: Date | null;
	infraction_type: number | null;
	penalty_type: number | null;
	time_penalty_ms: number | null;
	drive_through_num_laps: number | null;
	bop_amount: number | null;
	bop_cleared_in_num_laps: number | null;
	raw: string; // JSON text
}

export interface DriverRow {
	guid: string;
	name: string;
	nation: string | null;
	team: string | null;
	first_seen: Date;
	last_seen: Date;
}

export interface ParsedSession {
	session: SessionRow;
	cars: CarRow[];
	results: ResultRow[];
	laps: LapRow[];
	events: EventRow[];
	penalties: PenaltyRow[];
	drivers: DriverRow[];
}

/** Lap and best-lap values at or above this mean "no lap" (the server uses 999999999). */
const NO_LAP_MS = 999_999_999;
const NS_PER_MS = 1_000_000;

const FILE_NAME_RE = /^\d{4}_\d{1,2}_\d{1,2}_\d{1,2}_\d{1,2}_([A-Z]+)(?:-([a-z0-9-]+))?$/;

/** Splits `2026_12_8_22_21_PRACTICE-time-attack` into type and variant. */
export function parseFileName(fileName: string): { type: string | null; variant: string | null } {
	const m = FILE_NAME_RE.exec(fileName);
	if (!m) return { type: null, variant: null };
	return { type: m[1] ?? null, variant: m[2] ?? null };
}

function str(v: string | null | undefined): string | null {
	if (v === null || v === undefined) return null;
	const t = v.trim();
	return t === '' ? null : t;
}

function num(v: number | null | undefined): number | null {
	return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function int(v: number | null | undefined): number | null {
	const n = num(v);
	return n === null ? null : Math.round(n);
}

/** Class IDs are an all-zero UUID when no class is set. */
function classId(v: string | null | undefined): string | null {
	const s = str(v);
	return s === null || /^[0-]+$/.test(s) ? null : s;
}

function lapMs(v: number | null | undefined): number | null {
	const n = int(v);
	return n === null || n <= 0 || n >= NO_LAP_MS ? null : n;
}

function nsToMs(v: number | null | undefined): number | null {
	const n = num(v);
	return n === null ? null : Math.round(n / NS_PER_MS);
}

function date(v: string | null | undefined): Date | null {
	const s = str(v);
	if (s === null || s.startsWith('0001-01-01')) return null;
	const d = new Date(s);
	return Number.isNaN(d.getTime()) ? null : d;
}

/** Timestamps are Unix seconds from format Version 5 on. */
function unixTime(v: number | null | undefined, version: number): Date | null {
	const n = num(v);
	if (n === null || version < 5 || n <= 0) return null;
	return new Date(n * 1000);
}

/** Replay links end up in href attributes: only http(s), resolved against the server. */
function absoluteUrl(path: string | null | undefined, baseUrl: string): string | null {
	return httpUrlFrom(str(path), baseUrl);
}

class DriverCollector {
	#drivers = new Map<string, DriverRow>();
	constructor(private readonly seen: Date) {}

	add(guid: string | null | undefined, name: string | null | undefined, driver?: RawDriver | null) {
		const g = str(guid);
		const n = str(name);
		if (g === null || n === null) return;
		const existing = this.#drivers.get(g);
		const nation = str(driver?.Nation);
		const team = str(driver?.Team);
		if (existing) {
			existing.nation ??= nation;
			existing.team ??= team;
			return;
		}
		this.#drivers.set(g, {
			guid: g,
			name: n,
			nation,
			team,
			first_seen: this.seen,
			last_seen: this.seen
		});
	}

	/** Sorted by GUID so concurrent imports lock driver rows in the same order. */
	list(): DriverRow[] {
		return [...this.#drivers.values()].sort((a, b) => a.guid.localeCompare(b.guid));
	}
}

export interface ParseOptions {
	/** File name without `.json`, as listed on the server. */
	fileName: string;
	/** Server base URL, used to make replay links absolute. */
	baseUrl: string;
	/** The current time, for the future-date check (tests). Defaults to now. */
	now?: Date;
}

/** How far a session's date may lie ahead of now (clock skew, time zones). */
export const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

/**
 * A session dated more than MAX_FUTURE_MS ahead. Its drivers' last_seen would be in the
 * future, which pins their display name (the newest last_seen wins) until that date.
 */
export class FutureSessionError extends Error {}

export function parseSession(raw: RawSession, opts: ParseOptions): ParsedSession {
	const version = int(raw.Version) ?? 0;
	const fromName = parseFileName(opts.fileName);
	const type = str(raw.Type) ?? fromName.type;
	if (type === null) throw new Error(`session ${opts.fileName} has no Type`);
	const sessionDate = date(raw.Date);
	if (sessionDate === null) throw new Error(`session ${opts.fileName} has no valid Date`);
	const now = opts.now ?? new Date();
	if (sessionDate.getTime() - now.getTime() > MAX_FUTURE_MS)
		throw new FutureSessionError(
			`session ${opts.fileName} is dated ${sessionDate.toISOString()}, more than a day in the future`
		);
	const trackName = str(raw.TrackName);
	if (trackName === null) throw new Error(`session ${opts.fileName} has no TrackName`);

	const drivers = new DriverCollector(sessionDate);

	// Entry list first: it carries nation and team.
	const cars: CarRow[] = (raw.Cars ?? []).map((c, idx) => {
		drivers.add(c.Driver?.Guid, c.Driver?.Name, c.Driver);
		return {
			idx,
			car_id: int(c.CarId) ?? idx,
			model: str(c.Model) ?? '',
			skin: str(c.Skin),
			ballast_kg: int(c.BallastKG),
			restrictor: int(c.Restrictor),
			class_id: classId(c.ClassID ?? c.Driver?.ClassID),
			min_ping: int(c.MinPing),
			max_ping: int(c.MaxPing),
			driver_guid: str(c.Driver?.Guid),
			driver_name: str(c.Driver?.Name),
			driver_nation: str(c.Driver?.Nation),
			driver_team: str(c.Driver?.Team),
			driver_guids: c.Driver?.GuidsList?.filter((g) => str(g) !== null) ?? null
		};
	});

	const results: ResultRow[] = (raw.Result ?? []).map((r, i) => {
		drivers.add(r.DriverGuid, r.DriverName);
		const total = int(r.TotalTime);
		const grid = int(r.GridPosition);
		return {
			position: i + 1,
			car_id: int(r.CarId),
			driver_guid: str(r.DriverGuid),
			driver_name: str(r.DriverName),
			car_model: str(r.CarModel),
			best_lap_ms: lapMs(r.BestLap),
			total_time_ms: total !== null && total > 0 ? total : null,
			num_laps: int(r.NumLaps) ?? 0,
			grid_position: grid !== null && grid > 0 ? grid : null,
			has_penalty: r.HasPenalty ?? false,
			penalty_time_ms: nsToMs(r.PenaltyTime) ?? 0,
			lap_penalty: int(r.LapPenalty) ?? 0,
			disqualified: r.Disqualified ?? false,
			ballast_kg: int(r.BallastKG),
			restrictor: int(r.Restrictor),
			class_id: classId(r.ClassID),
			consistency_pct: null
		};
	});

	const lapCounters = new Map<string, number>();
	const laps: LapRow[] = [];
	(raw.Laps ?? []).forEach((l, idx) => {
		const lapTime = int(l.LapTime);
		if (lapTime === null) return;
		drivers.add(l.DriverGuid, l.DriverName);
		const key = `${l.CarId ?? ''}|${l.DriverGuid ?? ''}`;
		const lapNumber = (lapCounters.get(key) ?? 0) + 1;
		lapCounters.set(key, lapNumber);
		const c = l.Conditions;
		laps.push({
			idx,
			lap_number: lapNumber,
			car_id: int(l.CarId),
			driver_guid: str(l.DriverGuid),
			driver_name: str(l.DriverName),
			car_model: str(l.CarModel),
			lap_time_ms: lapTime,
			sectors_ms: l.Sectors?.map((s) => Math.round(s)) ?? null,
			cuts: int(l.Cuts) ?? 0,
			tyre: str(l.Tyre),
			ballast_kg: int(l.BallastKG),
			restrictor: int(l.Restrictor),
			class_id: classId(l.ClassID),
			contributed_to_fastest_lap: l.ContributedToFastestLap ?? null,
			timestamp_raw: int(l.Timestamp),
			completed_at: unixTime(l.Timestamp, version),
			ambient_temp: num(c?.Ambient),
			road_temp: num(c?.Road),
			grip: num(c?.Grip),
			wind_speed: num(c?.WindSpeed),
			wind_direction: num(c?.WindDirection),
			rain_intensity: num(c?.RainIntensity),
			rain_wetness: num(c?.RainWetness),
			rain_water: num(c?.RainWater),
			speed_trap_hits:
				l.SpeedTrapHits && l.SpeedTrapHits.length > 0 ? JSON.stringify(l.SpeedTrapHits) : null
		});
	});

	const events: EventRow[] = (raw.Events ?? []).map((e, idx) => {
		drivers.add(e.Driver?.Guid, e.Driver?.Name, e.Driver);
		drivers.add(e.OtherDriver?.Guid, e.OtherDriver?.Name, e.OtherDriver);
		return {
			idx,
			type: str(e.Type) ?? 'UNKNOWN',
			car_id: int(e.CarId),
			driver_guid: str(e.Driver?.Guid),
			driver_name: str(e.Driver?.Name),
			other_car_id: str(e.OtherDriver?.Guid) === null ? null : int(e.OtherCarId),
			other_driver_guid: str(e.OtherDriver?.Guid),
			other_driver_name: str(e.OtherDriver?.Name),
			impact_speed: num(e.ImpactSpeed),
			world_x: num(e.WorldPosition?.X),
			world_y: num(e.WorldPosition?.Y),
			world_z: num(e.WorldPosition?.Z),
			rel_x: num(e.RelPosition?.X),
			rel_y: num(e.RelPosition?.Y),
			rel_z: num(e.RelPosition?.Z),
			after_session_end: e.AfterSessionEnd ?? null,
			replay_url: absoluteUrl(e.ReplayURL, opts.baseUrl),
			timestamp_raw: int(e.Timestamp),
			occurred_at: unixTime(e.Timestamp, version)
		};
	});

	const penalties: PenaltyRow[] = (raw.Penalties ?? []).map((p, idx) => ({
		idx,
		car_id: int(p.CarID),
		driver_guid: str(p.DriverGUID),
		driver_name: str(p.DriverName),
		given_on_lap: int(p.GivenOnLap),
		given_at: date(p.GivenAtTime),
		infraction_type: int(p.InfractionType),
		penalty_type: int(p.PenaltyType),
		time_penalty_ms: nsToMs(p.TimePenaltyDuration),
		drive_through_num_laps: int(p.DriveThroughNumLaps),
		bop_amount: num(p.BoPAmount),
		bop_cleared_in_num_laps: int(p.BoPClearedInNumLaps),
		raw: JSON.stringify(p)
	}));

	// Consistency per driver name, from the laps in file order (as simresults.net does it).
	const consistency = consistencyByDriver(laps);
	for (const r of results)
		r.consistency_pct = r.driver_name ? (consistency.get(r.driver_name)?.percent ?? null) : null;

	const resultGuids = new Set(results.map((r) => r.driver_guid).filter((g) => g !== null));
	const carGuids = new Set(cars.map((c) => c.driver_guid).filter((g) => g !== null));
	const leader = results[0];

	return {
		session: {
			file_name: opts.fileName,
			format_version: version,
			type,
			variant: fromName.variant,
			date: sessionDate,
			track_name: trackName,
			track_config: str(raw.TrackConfig) ?? '',
			event_name: str(raw.EventName) ?? '',
			championship_id: str(raw.ChampionshipID),
			race_weekend_id: str(raw.RaceWeekendID),
			session_config: raw.SessionConfig ? JSON.stringify(raw.SessionConfig) : null,
			car_count: cars.filter((c) => c.driver_guid !== null).length,
			driver_count: resultGuids.size > 0 ? resultGuids.size : carGuids.size,
			lap_count: laps.length,
			event_count: events.length,
			leader_guid: leader?.driver_guid ?? null,
			leader_name: leader?.driver_name ?? null
		},
		cars,
		results,
		laps,
		events,
		penalties,
		drivers: drivers.list()
	};
}
