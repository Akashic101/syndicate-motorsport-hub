/**
 * Works out race consistency (results.consistency_pct) again for sessions already imported,
 * from their stored laps, then awards automatic achievements. New sessions get it from the
 * scrape itself; this is for history, or after the calculation in src/lib/consistency.ts changes.
 *
 *   bun run sync:consistency               # all sessions
 *   bun run sync:consistency --missing     # only sessions none of whose results has a value yet
 *   bun run sync:consistency --no-award    # don't award achievements afterwards
 *
 * Needs DATABASE_URL.
 */
import { parseArgs } from 'node:util';
import { consistencyByDriver, type ConsistencyLap } from '../src/lib/consistency.ts';
import { awardAchievements, connect } from './db.ts';

const { values: args } = parseArgs({
	options: {
		missing: { type: 'boolean', default: false },
		'no-award': { type: 'boolean', default: false }
	}
});

if (!process.env.DATABASE_URL) process.loadEnvFile();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

/** Sessions per round trip. */
const BATCH = 200;

const sql = connect(databaseUrl);
try {
	const started = Date.now();
	const sessions = await sql<{ id: number }[]>`
		select s.id from public.sessions s
		where s.duplicate_of is null
			and exists (select 1 from public.results r where r.session_id = s.id)
			${
				args.missing
					? sql`and not exists (
						select 1 from public.results r where r.session_id = s.id and r.consistency_pct is not null)`
					: sql``
			}
		order by s.id`;
	console.log(`Consistency: ${sessions.length} sessions to work out`);

	let withValue = 0;
	for (let i = 0; i < sessions.length; i += BATCH) {
		const ids = sessions.slice(i, i + BATCH).map((s) => s.id);
		const laps = await sql<(ConsistencyLap & { session_id: number })[]>`
			select session_id, driver_name, lap_time_ms, cuts from public.laps
			where session_id in ${sql(ids)}
			order by session_id, idx`;
		const bySession = new Map<number, ConsistencyLap[]>();
		for (const l of laps) {
			const list = bySession.get(l.session_id) ?? [];
			list.push(l);
			bySession.set(l.session_id, list);
		}

		const sids: number[] = [];
		const names: string[] = [];
		const pcts: number[] = [];
		for (const [sid, list] of bySession) {
			for (const [name, c] of consistencyByDriver(list)) {
				if (c.percent === null) continue;
				sids.push(sid);
				names.push(name);
				pcts.push(c.percent);
			}
		}

		await sql.begin(async (tx) => {
			await tx`update public.results set consistency_pct = null
				where session_id in ${tx(ids)} and consistency_pct is not null`;
			if (sids.length === 0) return;
			const updated = await tx`
				update public.results r set consistency_pct = v.pct
				from unnest(${sids}::bigint[], ${names}::text[], ${pcts}::numeric[]) as v(sid, name, pct)
				where r.session_id = v.sid and r.driver_name = v.name`;
			withValue += updated.count;
		});
		console.log(`  ${Math.min(i + BATCH, sessions.length)}/${sessions.length}`);
	}
	console.log(
		`Consistency: ${withValue} results with a value in ${((Date.now() - started) / 1000).toFixed(1)} s`
	);

	if (!args['no-award']) {
		const unlocks = await awardAchievements(sql);
		console.log(`Achievements: ${unlocks.length} new unlocks`);
		for (const u of unlocks) console.log(`  + ${u.achievement_key} for ${u.driver_guid}`);
	}
} finally {
	await sql.end({ timeout: 5 });
}
