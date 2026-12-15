/** A connected driver as the live timing shows them. */
export interface LiveDriver {
	guid: string;
	name: string;
	/** The car's display name (e.g. "Ginetta G40 Junior"). */
	car: string | null;
	/** The car's folder name, to match lap records. */
	carModel: string;
	position: number;
	laps: number;
	bestMs: number | null;
	lastMs: number | null;
	/** Gap to the car ahead (race) or to the fastest lap (practice, qualifying), as text. */
	gap: string | null;
	inPits: boolean;
	finished: boolean;
	/** From our own database (see withContext): profile link, flag, level, Elo, stored best. */
	context?: DriverContext;
}

export interface DriverContext {
	/** False for drivers we have never seen and for private profiles: no link to them. */
	profile: boolean;
	displayName: string | null;
	nation: string | null;
	level: number | null;
	elo: number | null;
	/** Their best lap here in this car before today (from the results we have). */
	storedBestMs: number | null;
	/** No lap at this track and layout in our results, with any car. */
	firstTime: boolean;
}

/** A Server Manager server's current session, for "Live on the servers" on the home page. */
export interface LiveServer {
	slug: string;
	name: string;
	track: string;
	trackConfig: string;
	/** The track's own name from its content, when the server knows it. */
	trackName: string | null;
	/** Practice, Qualifying, Race, or the server's own name for it (e.g. Booking). */
	session: string;
	/** Laps for a race over laps; null for timed sessions. */
	laps: number | null;
	/** Minutes for a timed session; null for races over laps. */
	minutes: number | null;
	startedAt: string | null;
	/** When a timed session ends (ISO), if known and still ahead. */
	endsAt: string | null;
	/** "Session 2 of 3": 1-based. */
	sessionNumber: number;
	sessionCount: number;
	airTemp: number | null;
	roadTemp: number | null;
	/** "Scattered clouds", from the weather preset. */
	weather: string | null;
	/** Content Manager link to join the server (from Server Manager's live timing page). */
	join: string | null;
	/** Lap record per car model on this track and layout, over all our servers. */
	records: Record<string, { ms: number; name: string | null }>;
	/** Connected drivers, in running order. */
	drivers: LiveDriver[];
}

/** Servers with drivers on track first (most drivers first), then the quiet ones. */
export function liveOrder(servers: LiveServer[]): LiveServer[] {
	return [...servers].sort(
		(a, b) => b.drivers.length - a.drivers.length || a.name.localeCompare(b.name)
	);
}

/** "12 min left", "1 h 5 min left", or null (unknown, over, or an open practice of days). */
export function timeLeft(endsAt: string | null, now = Date.now()): string | null {
	if (!endsAt) return null;
	const min = Math.round((Date.parse(endsAt) - now) / 60_000);
	if (!Number.isFinite(min) || min < 1 || min > 4 * 60) return null;
	return min < 60 ? `${min} min left` : `${Math.floor(min / 60)} h ${min % 60} min left`;
}

/**
 * How far the session is, 0–1: laps of the leader for races over laps, else time. Null when it
 * can't be told or for open practice that lasts days.
 */
export function progress(s: LiveServer, now = Date.now()): number | null {
	if (s.laps) {
		const lead = Math.max(0, ...s.drivers.map((d) => d.laps));
		return Math.min(1, lead / s.laps);
	}
	if (!s.minutes || !s.startedAt || s.minutes > 4 * 60) return null;
	const f = (now - Date.parse(s.startedAt)) / (s.minutes * 60_000);
	return Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : null;
}

/** The parts of Server Manager's race control state (event 200) we use. */
export interface RaceControl {
	SessionInfo?: {
		Track?: string;
		TrackConfig?: string;
		Name?: string;
		Type?: number;
		Time?: number; // minutes, for timed sessions
		Laps?: number;
		CurrentSessionIndex?: number;
		SessionCount?: number;
		AmbientTemp?: number;
		RoadTemp?: number;
		WeatherGraphics?: string;
	};
	TrackInfo?: { name?: string };
	SessionStartTime?: string;
	ConnectedDrivers?: {
		Drivers?: Record<string, RaceControlDriver>;
		GUIDsInPositionalOrder?: string[];
	};
}

interface RaceControlDriver {
	CarInfo?: {
		DriverName?: string;
		DriverGUID?: string;
		CarName?: string;
		CarModel?: string;
		IsSpectator?: boolean;
	};
	Position?: number;
	TotalNumLaps?: number;
	Split?: string;
	IsInPits?: boolean;
	HasCompletedSession?: boolean;
	Cars?: Record<string, { BestLap?: number; LastLap?: number; NumLaps?: number }>;
}

const SESSION: Record<number, LiveServer['session']> = {
	1: 'Practice',
	2: 'Qualifying',
	3: 'Race'
};

/**
 * A lap time in milliseconds. Server Manager sends Go durations (nanoseconds); a value below
 * 10^8 can only be milliseconds (as nanoseconds it would be a tenth of a second).
 */
export function lapMs(v: number | null | undefined): number | null {
	if (!v || v <= 0 || !Number.isFinite(v)) return null;
	return Math.round(v >= 1e8 ? v / 1e6 : v);
}

/** "sol_03_scattered_clouds_type=17_…" or "3_clear" → "Scattered clouds" / "Clear". */
export function weatherLabel(graphics: string | null | undefined): string | null {
	if (!graphics) return null;
	const words = graphics
		.replace(/_type=.*$/, '')
		.replace(/^sol_/, '')
		.replace(/^\d+_/, '')
		.replace(/_/g, ' ')
		.trim();
	return words ? words[0].toUpperCase() + words.slice(1) : null;
}

/** "+1.234" from milliseconds. */
function gapText(ms: number): string {
	return `+${(ms / 1000).toFixed(3)}`;
}

export function parseRaceControl(
	server: { slug: string; name: string },
	rc: RaceControl,
	now = Date.now()
): LiveServer {
	const info = rc.SessionInfo ?? {};
	const type = info.Type ?? 0;
	const connected = rc.ConnectedDrivers?.Drivers ?? {};
	const order = rc.ConnectedDrivers?.GUIDsInPositionalOrder ?? [];
	const guids = [...order, ...Object.keys(connected).filter((g) => !order.includes(g))];

	const drivers: LiveDriver[] = [];
	for (const g of guids) {
		const d = connected[g];
		const c = d?.CarInfo;
		if (!d || !c || c.IsSpectator) continue;
		const model = c.CarModel ?? '';
		const car = d.Cars?.[model] ?? Object.values(d.Cars ?? {})[0] ?? {};
		drivers.push({
			guid: c.DriverGUID || g,
			name: c.DriverName?.trim() || 'Driver',
			car: c.CarName?.trim() || null,
			carModel: model,
			position: d.Position || drivers.length + 1,
			laps: d.TotalNumLaps ?? car.NumLaps ?? 0,
			bestMs: lapMs(car.BestLap),
			lastMs: lapMs(car.LastLap),
			gap: d.Split?.trim() || null,
			inPits: !!d.IsInPits,
			finished: !!d.HasCompletedSession
		});
	}

	// Practice and qualifying run on best laps: order by them, gap to the fastest.
	if (type !== 3) {
		drivers.sort((a, b) => (a.bestMs ?? Infinity) - (b.bestMs ?? Infinity));
		const fastest = drivers[0]?.bestMs ?? null;
		drivers.forEach((d, i) => {
			d.position = i + 1;
			d.gap = fastest && d.bestMs && i > 0 ? gapText(d.bestMs - fastest) : null;
		});
	} else {
		drivers.sort((a, b) => a.position - b.position);
		if (drivers[0]) drivers[0].gap = null;
	}

	const start = rc.SessionStartTime ? Date.parse(rc.SessionStartTime) : NaN;
	const minutes = info.Laps ? 0 : (info.Time ?? 0);
	const endsAt =
		minutes > 0 && Number.isFinite(start) && start + minutes * 60_000 > now
			? new Date(start + minutes * 60_000).toISOString()
			: null;

	return {
		slug: server.slug,
		name: server.name,
		track: info.Track ?? '',
		trackConfig: info.TrackConfig ?? '',
		trackName: rc.TrackInfo?.name?.trim() || null,
		session: SESSION[type] ?? (info.Name || 'Session'),
		laps: info.Laps || null,
		minutes: minutes || null,
		startedAt: Number.isFinite(start) ? new Date(start).toISOString() : null,
		endsAt,
		sessionNumber: (info.CurrentSessionIndex ?? 0) + 1,
		sessionCount: Math.max(1, info.SessionCount ?? 1),
		airTemp: info.AmbientTemp ?? null,
		roadTemp: info.RoadTemp ?? null,
		weather: weatherLabel(info.WeatherGraphics),
		join: null,
		records: {},
		drivers
	};
}

/** The "Join" link on Server Manager's live timing page, or null. Only Content Manager links. */
export function parseJoinLink(html: string): string | null {
	const m = html.match(/href="(https:\/\/acstuff\.ru\/s\/q:race\/online\/join\?[^"]+)"/);
	if (!m) return null;
	const url = m[1].replace(/&amp;/g, '&');
	return /^https:\/\/acstuff\.ru\/s\/q:race\/online\/join\?[\w=&.%-]+$/.test(url) ? url : null;
}

/** A driver set a faster lap now than their best in our results. */
export function isNewBest(d: LiveDriver): boolean {
	const stored = d.context?.storedBestMs;
	return !!d.bestMs && !!stored && d.bestMs < stored;
}
