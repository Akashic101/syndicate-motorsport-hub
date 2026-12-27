import { error } from '@sveltejs/kit';
import type { TrackInfo } from '#lib/tracks.ts';
import { supabase } from './supabase';

type Response = { data: unknown; error: { message: string } | null };

/** Throws a 500 with the Supabase message when a query failed, otherwise returns its data. */
export function must<R extends Response>(res: R): Extract<R, { error: null }>['data'] {
	if (res.error) error(500, res.error.message);
	return res.data;
}

export async function servers() {
	return must(
		await supabase
			.from('servers')
			.select('id, slug, name, base_url, remote_title, last_scraped_at, last_scrape_error, listed')
			.order('sort_order')
	);
}

/** Fetches every row of a query in pages (PostgREST returns at most 1000 rows per request). */
export async function fetchAll<T>(
	query: (
		from: number,
		to: number
	) => PromiseLike<{ data: T[]; error: null } | { data: null; error: { message: string } }>,
	pageSize = 1000
): Promise<T[]> {
	const rows: T[] = [];
	for (let from = 0; ; from += pageSize) {
		const res = await query(from, from + pageSize - 1);
		if (res.error) error(500, res.error.message);
		const page = res.data;
		rows.push(...page);
		if (page.length < pageSize) return rows;
	}
}

let trackCache: { at: number; rows: TrackInfo[] } | null = null;
const TRACK_CACHE_MS = 5 * 60_000;

/** Readable names, years and layouts of all tracks (cached for 5 minutes). */
export async function trackInfo(): Promise<TrackInfo[]> {
	if (trackCache && Date.now() - trackCache.at < TRACK_CACHE_MS) return trackCache.rows;
	const rows = must(
		await supabase.from('track_info').select('track_name, track_config, name, year, decade, layout')
	);
	trackCache = { at: Date.now(), rows };
	return rows;
}

let carCache: { at: number; rows: [string, string][] } | null = null;

/** [model, name] of every catalogue car (cached for 5 minutes). */
export async function carNames(): Promise<[string, string][]> {
	if (carCache && Date.now() - carCache.at < TRACK_CACHE_MS) return carCache.rows;
	const rows = await fetchAll((from, to) =>
		supabase.from('content_cars').select('model, name').order('model').range(from, to)
	);
	carCache = { at: Date.now(), rows: rows.map((r) => [r.model, r.name]) };
	return carCache.rows;
}

/** Every race result of a driver (one row per race; a driver listed twice keeps the better position). */
export async function driverRaces(guid: string) {
	const rows = await fetchAll((from, to) =>
		supabase
			.from('results')
			.select(
				'position, grid_position, num_laps, disqualified, best_lap_ms, car_model, session:sessions!inner(id, file_name, date, track_name, track_config, event_name, driver_count, type, duplicate_of, server:servers!inner(slug))'
			)
			.eq('driver_guid', guid)
			.eq('session.type', 'RACE')
			.is('session.duplicate_of', null)
			.order('session_id')
			.order('position')
			.range(from, to)
	);
	const bySession = new Map<number, (typeof rows)[number]>();
	for (const r of rows) if (!bySession.has(r.session.id)) bySession.set(r.session.id, r);
	return [...bySession.values()]
		.map((r) => ({
			sessionId: r.session.id,
			server: r.session.server.slug,
			file: r.session.file_name,
			date: r.session.date,
			track: r.session.track_name,
			config: r.session.track_config,
			event: r.session.event_name,
			field: r.session.driver_count,
			position: r.position,
			grid: r.grid_position,
			classified: r.num_laps > 0 && !r.disqualified,
			disqualified: r.disqualified,
			car: r.car_model,
			bestLapMs: r.best_lap_ms
		}))
		.sort((a, b) => b.date.localeCompare(a.date));
}

/** Best clean lap per track layout and car over all servers. */
export async function driverBestLaps(guid: string) {
	const rows = must(
		await supabase
			.from('lap_records')
			.select('track_name, track_config, car_model, lap_time_ms, date')
			.eq('driver_guid', guid)
			.order('date', { ascending: false })
	);
	const best = new Map<string, (typeof rows)[number]>();
	for (const r of rows) {
		const k = `${r.track_name}|${r.track_config}|${r.car_model}`;
		const cur = best.get(k);
		if (!cur || (r.lap_time_ms ?? Infinity) < (cur.lap_time_ms ?? Infinity)) best.set(k, r);
	}
	return [...best.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
