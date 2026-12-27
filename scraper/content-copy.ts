/**
 * Copies the car/track catalogue from one database to another (e.g. local -> online) without
 * scraping again: content_cars, content_tracks and content_images (so later scrapes on the
 * target skip unchanged images). Then fills track names and refreshes the statistics.
 *
 *   SOURCE_DATABASE_URL=… DATABASE_URL=… bun scraper/content-copy.ts
 */
import { connect, refreshStats, syncTrackInfo } from './db.ts';
import { updateSetClause } from './sql-ident.ts';

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL;
if (!sourceUrl || !targetUrl) throw new Error('Set SOURCE_DATABASE_URL and DATABASE_URL');
if (sourceUrl === targetUrl) throw new Error('Source and target are the same database');

const source = connect(sourceUrl);
const target = connect(targetUrl);

const TABLES = [
	{ table: 'content_cars', key: ['model'] },
	{ table: 'content_tracks', key: ['track_name', 'track_config'] },
	{ table: 'content_images', key: ['path'] }
] as const;

try {
	for (const { table, key } of TABLES) {
		const rows = await source`select * from public.${source(table)}`;
		if (rows.length === 0) {
			console.log(`${table}: nothing to copy`);
			continue;
		}
		const columns = Object.keys(rows[0]!);
		// Column names go into SQL text: validated and quoted (throws on anything unexpected).
		const setClause = updateSetClause(columns, key);
		await target.begin(async (tx) => {
			for (let i = 0; i < rows.length; i += 500) {
				const chunk = rows.slice(i, i + 500);
				await tx`
					insert into public.${tx(table)} ${tx(chunk as never, columns)}
					on conflict (${tx(key as unknown as string[])}) do update set
					${tx.unsafe(setClause)}`;
			}
			// Rows that the source no longer has (removed from the servers).
			if (table === 'content_cars') {
				await tx`delete from public.content_cars where model <> all(${rows.map((r) => r.model as string)})`;
			} else if (table === 'content_tracks') {
				await tx`
					delete from public.content_tracks t where not exists (
						select 1 from unnest(${rows.map((r) => r.track_name as string)}::text[], ${rows.map((r) => r.track_config as string)}::text[]) k(n, c)
						where k.n = t.track_name and k.c = t.track_config)`;
			}
		});
		console.log(`${table}: ${rows.length} rows copied`);
	}
	console.log(`Track names: ${await syncTrackInfo(target)} written`);
	await refreshStats(target);
	console.log('Statistics refreshed');
} finally {
	await source.end();
	await target.end();
}
