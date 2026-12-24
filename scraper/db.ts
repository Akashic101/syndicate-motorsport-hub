import { createHash } from 'node:crypto';
import postgres, { type ISql, type Sql } from 'postgres';
import { parseSession } from './parse.ts';
import { inferTrack } from './tracks.ts';
import type { RawSession } from './types.ts';

export interface Server {
	id: number;
	slug: string;
	name: string;
	base_url: string;
}

export function connect(databaseUrl: string): Sql {
	return postgres(databaseUrl, {
		max: 4,
		// Works with Supabase's transaction pooler (port 6543) as well as direct connections.
		prepare: false,
		onnotice: () => {}
	});
}

export async function enabledServers(sql: Sql, only?: string[]): Promise<Server[]> {
	const rows = await sql<Server[]>`
		select id, slug, name, base_url from public.servers
		where enabled ${only && only.length > 0 ? sql`and slug in ${sql(only)}` : sql``}
		order by sort_order, id`;
	return [...rows];
}

export async function knownFiles(sql: Sql, serverId: number): Promise<Set<string>> {
	const rows = await sql<{ file_name: string }[]>`
		select file_name from public.sessions where server_id = ${serverId}`;
	return new Set(rows.map((r) => r.file_name));
}

export async function markServer(
	sql: Sql,
	serverId: number,
	title: string | null,
	error: string | null
) {
	await sql`
		update public.servers
		set last_scraped_at = now(),
			last_scrape_error = ${error},
			remote_title = coalesce(${title}::text, remote_title)
		where id = ${serverId}`;
}

/** Removes every imported session (and with them laps, results, ...). Drivers are kept. */
export async function deleteAllSessions(sql: Sql) {
	await sql`truncate public.sessions, public.session_cars, public.results, public.laps, public.events, public.penalties`;
}

/**
 * Infers name, year and layout for every track + layout that has sessions or is installed
 * on a server (content_tracks). Rows marked
 * source = 'manual' are never changed. Returns the number of rows written.
 */
export async function syncTrackInfo(sql: Sql): Promise<number> {
	const combos = await sql<{ track_name: string; track_config: string }[]>`
		select track_name, track_config from public.sessions
		union
		select track_name, track_config from public.content_tracks`;
	if (combos.length === 0) return 0;
	const rows = combos.map((c) => ({
		track_name: c.track_name,
		track_config: c.track_config,
		...inferTrack(c.track_name, c.track_config)
	}));
	const written = await sql`
		insert into public.track_info ${sql(rows, 'track_name', 'track_config', 'name', 'year', 'decade', 'layout')}
		on conflict (track_name, track_config) do update set
			name = excluded.name,
			year = excluded.year,
			decade = excluded.decade,
			layout = excluded.layout,
			updated_at = now()
		where track_info.source = 'auto'
			and (track_info.name, track_info.year, track_info.decade, track_info.layout)
				is distinct from (excluded.name, excluded.year, excluded.decade, excluded.layout)`;
	return written.count;
}

export async function refreshStats(sql: Sql) {
	await sql`select public.refresh_stats()`;
}

export interface Unlock {
	driver_guid: string;
	achievement_key: string;
}

/**
 * Unlocks threshold achievements (races, wins, laps, tracks …) that drivers have reached.
 * Run after refreshStats. Returns only the new unlocks; nothing is ever taken away.
 */
export async function awardAchievements(sql: ISql): Promise<Unlock[]> {
	const [fn] = await sql<{ ok: boolean }[]>`
		select to_regprocedure('public.award_achievements()') is not null as ok`;
	if (!fn?.ok) return []; // migration not applied yet
	return [
		...(await sql<Unlock[]>`select driver_guid, achievement_key from public.award_achievements()`)
	];
}

export function hashContent(text: string): string {
	return createHash('sha256').update(text).digest('hex');
}

/** Bulk insert in chunks that stay below Postgres' 65535 parameter limit. */
async function insertRows<T extends object>(tx: ISql, table: string, rows: T[], sessionId: number) {
	if (rows.length === 0) return;
	const columns = Object.keys(rows[0]!).length + 1;
	const chunk = Math.max(1, Math.floor(60_000 / columns));
	for (let i = 0; i < rows.length; i += chunk) {
		const part = rows.slice(i, i + chunk).map((r) => ({ session_id: sessionId, ...r }));
		await tx`insert into ${tx(table)} ${tx(part)}`;
	}
}

export type IngestOutcome = 'imported' | 'duplicate';

/**
 * Imports one result file in a single transaction. When the exact same file was already
 * imported from another server, only a session row pointing at the original is stored.
 * `now` is only for the future-date check.
 */
export async function ingestSession(
	sql: Sql,
	server: Server,
	fileName: string,
	text: string,
	now = new Date()
): Promise<IngestOutcome> {
	const raw = JSON.parse(text.replace(/^\uFEFF/, '')) as RawSession;
	// Throws FutureSessionError for a session dated more than a day ahead: nothing is written.
	const parsed = parseSession(raw, { fileName, baseUrl: server.base_url, now });
	const hash = hashContent(text);

	return sql.begin(async (tx) => {
		const [original] = await tx<{ id: number }[]>`
			select id from public.sessions
			where content_hash = ${hash} and duplicate_of is null
			order by id limit 1`;

		const [row] = await tx<{ id: number }[]>`
			insert into public.sessions ${tx({
				...parsed.session,
				server_id: server.id,
				content_hash: hash,
				duplicate_of: original?.id ?? null
			})}
			returning id`;
		const sessionId = row!.id;
		if (original) return 'duplicate';

		if (parsed.drivers.length > 0) {
			await tx`
				insert into public.drivers ${tx(parsed.drivers)}
				on conflict (guid) do update set
					name = case when excluded.last_seen >= drivers.last_seen then excluded.name else drivers.name end,
					nation = case when excluded.last_seen >= drivers.last_seen
						then coalesce(excluded.nation, drivers.nation) else coalesce(drivers.nation, excluded.nation) end,
					team = case when excluded.last_seen >= drivers.last_seen
						then coalesce(excluded.team, drivers.team) else coalesce(drivers.team, excluded.team) end,
					first_seen = least(drivers.first_seen, excluded.first_seen),
					last_seen = greatest(drivers.last_seen, excluded.last_seen)`;
		}

		await insertRows(tx, 'session_cars', parsed.cars, sessionId);
		await insertRows(tx, 'results', parsed.results, sessionId);
		await insertRows(tx, 'laps', parsed.laps, sessionId);
		await insertRows(tx, 'events', parsed.events, sessionId);
		await insertRows(tx, 'penalties', parsed.penalties, sessionId);
		return 'imported';
	});
}
