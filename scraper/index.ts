/**
 * Scrapes every enabled server's results list, downloads new result files and imports them.
 *
 *   bun run scrape                     # new sessions on all enabled servers
 *   bun run scrape --full           # walk every list page instead of stopping at known sessions
 *   bun run scrape --server server-1 --server vilez
 *   bun run scrape --cache-dir .cache/results   # keep downloaded files on disk and reuse them
 *   bun run scrape --reimport       # delete all imported sessions and import everything again
 *   bun run scrape --tracks-only    # only re-infer track names, years and layouts
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import {
	awardAchievements,
	connect,
	deleteAllSessions,
	enabledServers,
	ingestSession,
	knownFiles,
	markServer,
	refreshStats,
	syncTrackInfo,
	type Server
} from './db.ts';
import { resultCachePath } from './cache.ts';
import { fetchResultsPage, fetchText, resultFileUrl } from './http.ts';
import { FutureSessionError } from './parse.ts';

/** Stop walking list pages after this many pages in a row with only known sessions. */
const KNOWN_PAGES_BEFORE_STOP = 2;
const MAX_PAGES = 2000;

const { values: args } = parseArgs({
	options: {
		full: { type: 'boolean', default: false },
		server: { type: 'string', multiple: true },
		'cache-dir': { type: 'string' },
		concurrency: { type: 'string', default: '4' },
		limit: { type: 'string' },
		reimport: { type: 'boolean', default: false },
		'tracks-only': { type: 'boolean', default: false }
	}
});

try {
	process.loadEnvFile();
} catch {
	// No .env file: rely on the environment (e.g. GitHub Actions secrets).
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
	console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
	process.exit(2);
}

const concurrency = Math.max(1, Number(args.concurrency) || 4);
const limit = args.limit ? Number(args.limit) : Infinity;
const cacheDir = args['cache-dir'];
const sql = connect(databaseUrl);

function log(server: Server, message: string) {
	console.log(`[${server.slug}] ${message}`);
}

/** Collects file names from the list pages, newest first. */
async function listFiles(server: Server, known: Set<string>, full: boolean) {
	const files: string[] = [];
	const seen = new Set<string>();
	let title: string | null = null;
	let knownStreak = 0;
	for (let page = 0; page < MAX_PAGES; page++) {
		const result = await fetchResultsPage(server.base_url, page);
		title ??= result.title;
		const fresh = result.files.filter((f) => !seen.has(f));
		if (fresh.length === 0) break; // past the last page
		fresh.forEach((f) => seen.add(f));
		files.push(...fresh);
		if (!full) {
			knownStreak = fresh.every((f) => known.has(f)) ? knownStreak + 1 : 0;
			if (knownStreak >= KNOWN_PAGES_BEFORE_STOP) break;
		}
	}
	return { files, title };
}

async function download(server: Server, fileName: string): Promise<string> {
	const cachePath = cacheDir ? resultCachePath(cacheDir, server.base_url, fileName) : null;
	if (cachePath) {
		try {
			return await readFile(cachePath, 'utf8');
		} catch {
			// not cached yet
		}
	}
	const text = await fetchText(resultFileUrl(server.base_url, fileName));
	if (cachePath) {
		await mkdir(dirname(cachePath), { recursive: true });
		await writeFile(cachePath, text);
	}
	return text;
}

function isDeadlock(err: unknown) {
	return typeof err === 'object' && err !== null && 'code' in err && err.code === '40P01';
}

async function importOne(server: Server, fileName: string) {
	const text = await download(server, fileName);
	for (let attempt = 1; ; attempt++) {
		try {
			return await ingestSession(sql, server, fileName, text);
		} catch (err) {
			if (isDeadlock(err) && attempt < 3) continue;
			throw err;
		}
	}
}

async function runPool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
	let next = 0;
	const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
		while (next < items.length) {
			const item = items[next++]!;
			await fn(item);
		}
	});
	await Promise.all(workers);
}

interface ServerSummary {
	server: string;
	listed: number;
	imported: number;
	duplicates: number;
	skipped: number;
	failed: number;
	error?: string;
}

async function scrapeServer(server: Server): Promise<ServerSummary> {
	const summary: ServerSummary = {
		server: server.slug,
		listed: 0,
		imported: 0,
		duplicates: 0,
		skipped: 0,
		failed: 0
	};
	let title: string | null = null;
	try {
		const known = await knownFiles(sql, server.id);
		const listing = await listFiles(server, known, args.full || known.size === 0);
		title = listing.title;
		summary.listed = listing.files.length;
		// Oldest first, so the original of a file copied between servers is the earliest import.
		const todo = listing.files
			.filter((f) => !known.has(f))
			.reverse()
			.slice(0, limit);
		log(server, `${listing.files.length} sessions listed, ${todo.length} new`);

		const failures: string[] = [];
		let done = 0;
		await runPool(todo, concurrency, async (fileName) => {
			try {
				const outcome = await importOne(server, fileName);
				if (outcome === 'duplicate') summary.duplicates++;
				else summary.imported++;
			} catch (err) {
				if (err instanceof FutureSessionError) {
					// Not imported and not an error: it is listed again next run and imported once
					// its date is no longer in the future.
					summary.skipped++;
					log(server, `SKIPPED ${fileName}: ${err.message}`);
				} else {
					summary.failed++;
					const message = err instanceof Error ? err.message : String(err);
					failures.push(`${fileName}: ${message}`);
					log(server, `FAILED ${fileName}: ${message}`);
				}
			}
			done++;
			if (done % 100 === 0) log(server, `${done}/${todo.length}`);
		});

		const error =
			failures.length > 0 ? `${failures.length} file(s) failed, first: ${failures[0]}` : null;
		await markServer(sql, server.id, title, error);
		if (error) summary.error = error;
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		summary.error = message;
		log(server, `ERROR ${message}`);
		await markServer(sql, server.id, title, message).catch(() => {});
	}
	log(
		server,
		`done: ${summary.imported} imported, ${summary.duplicates} copies of other servers' sessions, ${summary.skipped} skipped (dated in the future), ${summary.failed} failed`
	);
	return summary;
}

async function updateTracks() {
	const changed = await syncTrackInfo(sql);
	console.log(`Track names, years and layouts: ${changed} updated`);
}

async function main() {
	if (args['tracks-only']) {
		await updateTracks();
		return;
	}
	if (args.reimport) {
		if (args.server?.length)
			throw new Error('--reimport always re-imports every server; drop --server');
		console.log('Deleting all imported sessions ...');
		await deleteAllSessions(sql);
	}

	const servers = await enabledServers(sql, args.server);
	if (servers.length === 0) throw new Error('No enabled servers match.');

	const summaries: ServerSummary[] = [];
	// Servers run one after another so duplicates always resolve to the lower sort_order server.
	for (const server of servers) summaries.push(await scrapeServer(server));

	await updateTracks();
	console.log('Refreshing statistics ...');
	await refreshStats(sql);
	const unlocks = await awardAchievements(sql);
	console.log(`Achievements: ${unlocks.length} new unlocks`);
	for (const u of unlocks) console.log(`  + ${u.achievement_key} for ${u.driver_guid}`);
	console.table(summaries);

	const failed = summaries.some((s) => s.error);
	process.exitCode = failed ? 1 : 0;
}

main()
	.catch((err) => {
		console.error(err);
		process.exitCode = 1;
	})
	.finally(() => sql.end({ timeout: 5 }));
