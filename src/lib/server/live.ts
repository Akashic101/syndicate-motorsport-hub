import { supabase } from '#lib/server/supabase.ts';
import {
	parseJoinLink,
	parseRaceControl,
	type DriverContext,
	type LiveServer,
	type RaceControl
} from '#lib/live.ts';

// What's happening on the servers right now, read from Server Manager's race control websocket.
// Its first message (event 200) is the full state: session, track and connected drivers.

const TIMEOUT_MS = 4000;
const TTL_MS = 15_000;
const JOIN_TTL_MS = 10 * 60_000;
const joinLinks = new Map<string, { at: number; value: Promise<string | null> }>();
let cached: { at: number; value: Promise<LiveServer[]> } | null = null;

function firstMessage(url: string): Promise<RaceControl | null> {
	return new Promise((done) => {
		let ws: WebSocket;
		try {
			ws = new WebSocket(url);
		} catch {
			done(null);
			return;
		}
		const finish = (v: RaceControl | null) => {
			clearTimeout(timer);
			try {
				ws.close();
			} catch {
				// already closed
			}
			done(v);
		};
		const timer = setTimeout(() => finish(null), TIMEOUT_MS);
		ws.onmessage = (e) => {
			try {
				const msg = JSON.parse(String(e.data)) as { EventType?: number; Message?: RaceControl };
				if (msg.EventType === 200) finish(msg.Message ?? null);
			} catch {
				finish(null);
			}
		};
		ws.onerror = () => finish(null);
		ws.onclose = () => finish(null);
	});
}

/** Server Manager shows a Content Manager "Join" link on its live timing page while it runs. */
function joinLink(baseUrl: string): Promise<string | null> {
	const hit = joinLinks.get(baseUrl);
	if (hit && Date.now() - hit.at < JOIN_TTL_MS) return hit.value;
	const value = fetch(`${baseUrl}/live-timing`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
		.then((r) => (r.ok ? r.text() : ''))
		.then(parseJoinLink)
		.catch(() => null);
	joinLinks.set(baseUrl, { at: Date.now(), value });
	return value;
}

/** Profile, flag, level and Elo of the connected drivers, plus their stored best laps here. */
async function addContext(servers: LiveServer[]): Promise<void> {
	const guids = [...new Set(servers.flatMap((s) => s.drivers.map((d) => d.guid)))];
	const [known, settings, levels, ratings] = guids.length
		? await Promise.all([
				supabase.from('drivers').select('guid, nation').in('guid', guids),
				supabase
					.from('driver_settings')
					.select('steam_guid, display_name, nation, profile_public')
					.in('steam_guid', guids),
				supabase.from('driver_levels').select('driver_guid, level').in('driver_guid', guids),
				supabase.from('driver_ratings').select('driver_guid, elo').in('driver_guid', guids)
			])
		: [];
	const nations = new Map((known?.data ?? []).map((d) => [d.guid, d.nation]));
	const prefs = new Map((settings?.data ?? []).map((d) => [d.steam_guid, d]));
	const level = new Map((levels?.data ?? []).map((d) => [d.driver_guid, d.level]));
	const elo = new Map((ratings?.data ?? []).map((d) => [d.driver_guid, d.elo]));

	await Promise.all(
		servers.map(async (s) => {
			const ids = s.drivers.map((d) => d.guid);
			const cars = [...new Set(s.drivers.map((d) => d.carModel).filter(Boolean))];
			const [bests, records] = await Promise.all([
				ids.length
					? supabase
							.from('lap_records')
							.select('driver_guid, car_model, lap_time_ms')
							.eq('track_name', s.track)
							.eq('track_config', s.trackConfig)
							.in('driver_guid', ids)
					: null,
				cars.length
					? supabase
							.from('lap_record_holders')
							.select('car_model, lap_time_ms, driver_name')
							.eq('track_name', s.track)
							.eq('track_config', s.trackConfig)
							.in('car_model', cars)
					: null
			]);
			for (const r of records?.data ?? []) {
				if (r.car_model) s.records[r.car_model] = { ms: r.lap_time_ms, name: r.driver_name };
			}
			const here = new Set<string>();
			const best = new Map<string, number>();
			for (const b of bests?.data ?? []) {
				if (!b.driver_guid) continue;
				here.add(b.driver_guid);
				const k = `${b.driver_guid}|${b.car_model}`;
				best.set(k, Math.min(best.get(k) ?? Infinity, b.lap_time_ms));
			}
			for (const d of s.drivers) {
				const p = prefs.get(d.guid);
				const context: DriverContext = {
					profile: nations.has(d.guid) && p?.profile_public !== false,
					displayName: p?.display_name?.trim() || null,
					nation: p?.nation ?? nations.get(d.guid) ?? null,
					level: level.get(d.guid) ?? null,
					elo: elo.has(d.guid) ? Math.round(elo.get(d.guid)!) : null,
					storedBestMs: best.get(`${d.guid}|${d.carModel}`) ?? null,
					firstTime: !here.has(d.guid)
				};
				d.context = context;
			}
		})
	);
}

async function read(): Promise<LiveServer[]> {
	const { data: list } = await supabase
		.from('servers')
		.select('slug, name, base_url')
		.eq('enabled', true)
		.eq('listed', true)
		.order('sort_order');
	if (!list) return [];
	const states = await Promise.all(
		list.map(async (s) => {
			const url = `${s.base_url.replace(/^http/, 'ws')}/api/race-control`;
			const [rc, join] = await Promise.all([firstMessage(url), joinLink(s.base_url)]);
			return rc ? { ...parseRaceControl(s, rc), join } : null;
		})
	);
	// A server with no track loaded isn't running a session.
	const live = states.filter((s): s is LiveServer => s !== null && s.track !== '');
	await addContext(live).catch(() => undefined);
	return live;
}

/** Every reachable server's session, remembered for 15 seconds. */
export function liveServers(): Promise<LiveServer[]> {
	if (!cached || Date.now() - cached.at > TTL_MS) {
		cached = { at: Date.now(), value: read().catch(() => []) };
	}
	return cached.value;
}
