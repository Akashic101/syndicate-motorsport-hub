/**
 * Recalculates every driver's XP and level (public.refresh_driver_xp) from the stored
 * results, championships, achievements and community data. The whole ledger is rebuilt
 * each time, so a value changed in public.xp_rules applies to all history.
 *
 *   bun run sync:xp
 *
 * Runs after the scrape, the championship sync and the achievement mirror, so it sees
 * their new rows. Needs DATABASE_URL.
 */
import { connect } from './db.ts';

if (!process.env.DATABASE_URL) process.loadEnvFile();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

const sql = connect(databaseUrl);
try {
	const started = Date.now();
	const [row] = await sql<{ drivers: number }[]>`select public.refresh_driver_xp() as drivers`;
	const [top] = await sql<{ level: number; xp: number }[]>`
		select level, xp from public.driver_levels order by xp desc limit 1`;
	console.log(
		`XP: ${row?.drivers ?? 0} drivers with a level (highest: level ${top?.level ?? 1}, ${top?.xp ?? 0} XP) in ${((Date.now() - started) / 1000).toFixed(1)} s`
	);
} finally {
	await sql.end({ timeout: 5 });
}
