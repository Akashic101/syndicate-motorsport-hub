/**
 * Matches track folders to real circuits on Wikidata and copies their facts (opening year,
 * location, Wikipedia summary, a photo with its credit) into public.circuits.
 *
 *   bun run sync:circuits                    new folders, plus facts older than 30 days
 *   bun run sync:circuits --dry-run          look everything up, write nothing
 *   bun run sync:circuits --rematch          match automatic rows again (manual ones stay)
 *   bun run sync:circuits --refresh          copy the facts of every matched circuit again
 *   bun run sync:circuits --only ks_monza    one folder (repeatable); implies --rematch
 *   bun run sync:circuits --max-minutes 10   stop starting lookups after 10 minutes; the
 *                                            next run carries on (Wikimedia rate-limits)
 *
 * Needs DATABASE_URL. Mods correct matches on /admin/circuits; those rows are never
 * re-matched. Set WIKIMEDIA_CONTACT (a URL or e-mail) to tell Wikimedia who is asking.
 */
import { parseArgs } from 'node:util';
import { connect } from './db.ts';
import { circuitFacts, findCircuit, nameVariants, type CircuitFacts } from '../src/lib/wikidata.ts';

const { values: args } = parseArgs({
	options: {
		'dry-run': { type: 'boolean', default: false },
		rematch: { type: 'boolean', default: false },
		refresh: { type: 'boolean', default: false },
		only: { type: 'string', multiple: true },
		'max-minutes': { type: 'string' }
	}
});
const dry = args['dry-run'];
const only = args.only ?? [];
const rematch = args.rematch || only.length > 0;

if (!process.env.DATABASE_URL) process.loadEnvFile();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');
const sql = connect(databaseUrl);

const STALE_DAYS = 30;
const maxMinutes = Number(args['max-minutes'] ?? Infinity);
if (!(maxMinutes > 0)) throw new Error('--max-minutes needs a positive number');
const stopAt = Date.now() + maxMinutes * 60_000;
const FACT_COLUMNS = [
	'label',
	'wikipedia_url',
	'summary',
	'opened',
	'latitude',
	'longitude',
	'location',
	'country',
	'website',
	'image_url',
	'image_page_url',
	'image_credit',
	'image_license'
] as const;

type Folder = { track_name: string; name: string; country: string | null };
type Row = {
	track_name: string;
	wikidata_id: string | null;
	match_source: 'auto' | 'manual';
	synced_at: Date | null;
};

const stale = (d: Date | null) => !d || Date.now() - d.getTime() > STALE_DAYS * 86_400_000;
const emptyFacts = Object.fromEntries(FACT_COLUMNS.map((c) => [c, null]));

async function main() {
	// Every folder with its readable circuit name and the country its config names.
	const folders = await sql<Folder[]>`
		select track_name, min(name) as name, max(country) as country from (
			select ti.track_name, ti.name, ct.country
			from public.track_info ti
			left join public.content_tracks ct using (track_name, track_config)
			union all
			select ct.track_name, coalesce(nullif(ct.track_title, ''), ct.name, ct.track_name), ct.country
			from public.content_tracks ct
			where not exists (select 1 from public.track_info ti where ti.track_name = ct.track_name)
		) f
		${only.length ? sql`where track_name in ${sql(only)}` : sql``}
		group by track_name
		order by track_name`;
	const rows = new Map(
		(
			await sql<Row[]>`select track_name, wikidata_id, match_source, synced_at from public.circuits`
		).map((r) => [r.track_name, r])
	);

	// Folders of the same circuit share searches and facts within a run.
	const matches = new Map<string, string | null>();
	const factsById = new Map<string, CircuitFacts | null>();
	let matched = 0;
	let refreshed = 0;
	let unmatched = 0;
	let failed = 0;

	let skipped = 0;
	for (const f of folders) {
		const row = rows.get(f.track_name);
		const manual = row?.match_source === 'manual';
		const tryMatch = !manual && (!row || rematch || (!row.wikidata_id && stale(row.synced_at)));
		let qid = row?.wikidata_id ?? null;

		try {
			if (tryMatch) {
				const country = f.country?.trim() || null;
				const key = `${f.name}|${country ?? ''}`;
				if (!matches.has(key)) {
					let found: string | null = null;
					for (const variant of nameVariants(f.name, !!country)) {
						found = await findCircuit(variant, country);
						if (found) break;
					}
					matches.set(key, found);
				}
				qid = matches.get(key) ?? null;
			}

			const needFacts =
				!!qid &&
				(args.refresh || tryMatch || qid !== row?.wikidata_id || stale(row?.synced_at ?? null));
			if (!tryMatch && !needFacts) continue;
			if (Date.now() > stopAt) {
				skipped++;
				continue;
			}

			let facts: CircuitFacts | null = null;
			if (qid && needFacts) {
				if (!factsById.has(qid)) factsById.set(qid, await circuitFacts(qid));
				facts = factsById.get(qid) ?? null;
				// The item was deleted or merged away: let the next run match again.
				if (!facts && !manual) qid = null;
			}

			const changed = qid !== (row?.wikidata_id ?? null);
			if (qid && facts) {
				if (changed) matched++;
				else refreshed++;
				console.log(
					`${changed ? '+' : '·'} ${f.track_name.padEnd(34)} ${facts.label ?? qid}${facts.opened ? ` (${facts.opened})` : ''}`
				);
			} else if (tryMatch) {
				unmatched++;
				if (row?.wikidata_id) console.log(`- ${f.track_name.padEnd(34)} no longer matches`);
			}
			if (dry) continue;

			const values = facts
				? { ...emptyFacts, ...Object.fromEntries(FACT_COLUMNS.map((c) => [c, facts[c]])) }
				: qid
					? null // matched, facts unchanged
					: emptyFacts;
			const update = {
				...(manual ? {} : { wikidata_id: qid }),
				...(values ?? {}),
				synced_at: new Date()
			};
			await sql`
				insert into public.circuits ${sql({ track_name: f.track_name, wikidata_id: qid, ...(values ?? {}), synced_at: new Date() })}
				on conflict (track_name) do update set ${sql(update)}`;
		} catch (e) {
			failed++;
			console.error(`! ${f.track_name}: ${e instanceof Error ? e.message : String(e)}`);
		}
	}

	console.log(
		`${dry ? '[dry run, nothing written] ' : ''}Circuits: ${folders.length} folders, ${matched} newly matched, ${refreshed} refreshed, ${unmatched} without a real circuit${failed ? `, ${failed} failed` : ''}${skipped ? `, ${skipped} left for the next run (time limit)` : ''}`
	);
	if (failed) process.exitCode = 1;
}

try {
	await main();
} catch (e) {
	console.error(e instanceof Error ? e.message : e);
	process.exitCode = 1;
} finally {
	await sql.end({ timeout: 5 });
}
