/**
 * Driver consistency, calculated exactly as simresults.net does it
 * (mauserrifle/simresults: Participant::getConsistency / getConsistencyPercentage,
 * read with Data_Reader_AssettoCorsaServerJson), so both sites show the same numbers.
 *
 * - Laps are grouped by driver name, in file order (not by GUID or car).
 * - A driver needs at least 2 completed laps.
 * - Best lap: the fastest lap without cuts (the earliest one on a tie).
 * - Counted laps: all others without cuts, except the first lap and laps at least
 *   21 seconds slower than the best. (simresults also skips pit laps, but its reader
 *   never marks any in these files.)
 * - Consistency = average of the counted laps − best lap, in seconds.
 * - Percentage = 100 − consistency / best lap × 100.
 */

export interface ConsistencyLap {
	driver_name: string | null;
	lap_time_ms: number;
	cuts: number;
}

export interface Consistency {
	/** Average of the counted laps minus the best lap, in seconds (4 decimals). */
	seconds: number;
	/** 100 − seconds / best lap × 100 (2 decimals); null when seconds is 0. */
	percent: number | null;
}

/** The server writes this LapTime for a lap it has no time for; simresults leaves such laps without a time. */
const NO_TIME_MS = 99_999;
/** Laps this many seconds (or more) slower than the best lap are left out. */
const SLOW_LAP_SECONDS = 21;

/** PHP's round(): half away from zero, after pre-rounding away float noise (0.285 * 100 → 28.5). */
export function phpRound(value: number, precision: number): number {
	const factor = 10 ** precision;
	const scaled = Number((Math.abs(value) * factor).toPrecision(15));
	return (Math.sign(value) * Math.round(scaled)) / factor;
}

/** Consistency of one driver's laps, given in file order; null where simresults shows none. */
export function consistency(laps: readonly ConsistencyLap[]): Consistency | null {
	// Times in seconds as simresults stores them; null = not completed.
	const times = laps.map((l) =>
		l.lap_time_ms === NO_TIME_MS ? null : phpRound(l.lap_time_ms / 1000, 4)
	);
	const valid = laps.map((l, i) => times[i] !== null && l.cuts === 0);

	if (times.filter((t) => t !== null).length <= 1) return null;

	let best = -1;
	times.forEach((t, i) => {
		if (valid[i] && t !== null && (best === -1 || t < (times[best] as number))) best = i;
	});
	if (best === -1) return null;
	const bestTime = times[best] as number;

	const counted: number[] = [];
	times.forEach((t, i) => {
		if (i === best || !valid[i] || t === null || i === 0) return;
		if (t >= bestTime + SLOW_LAP_SECONDS) return;
		counted.push(t);
	});
	if (counted.length === 0 || new Set(counted).size === 1) return null;

	const total = counted.reduce((sum, t) => sum + t, 0);
	if (!total) return null;
	const seconds = phpRound(total / counted.length - bestTime, 4);

	// simresults shows no percentage for 0 (and would divide by zero for a 0 best lap).
	const percent = seconds && bestTime ? phpRound(100 - seconds / (bestTime / 100), 2) : null;
	return { seconds, percent };
}

/** Consistency per driver name for all laps of a session, given in file order. */
export function consistencyByDriver(laps: readonly ConsistencyLap[]): Map<string, Consistency> {
	const byName = new Map<string, ConsistencyLap[]>();
	for (const l of laps) {
		// simresults drops participants without a name.
		if (!l.driver_name) continue;
		const list = byName.get(l.driver_name) ?? [];
		list.push(l);
		byName.set(l.driver_name, list);
	}
	const result = new Map<string, Consistency>();
	for (const [name, list] of byName) {
		const c = consistency(list);
		if (c) result.set(name, c);
	}
	return result;
}
