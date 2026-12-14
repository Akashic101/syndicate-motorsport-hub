/**
 * Copies championships from every enabled server's Server Manager: classes and points, rounds,
 * entrants, results and standings (scored like Server Manager does, see championship-score.ts).
 *
 *   bun run sync:championships               championships that changed since the last run
 *   bun run sync:championships --full     download every championship again
 *   bun run sync:championships --check    also compare with Server Manager's own standings page
 *   bun run sync:championships --dry-run  score and report, write nothing
 *
 * A championship that isn't in the database yet is created (name from Server Manager; edit it
 * in the table editor). Championships without any result (templates, sign-ups) are skipped, as
 * are those in championship_manager_ignored. Needs DATABASE_URL.
 */
import { parseArgs } from 'node:util';
import type { ISql } from 'postgres';
import {
	scoreChampionship,
	type AcsmChampionship,
	type ScoredChampionship
} from './championship-score.ts';
import { parseChampionshipList, parseOfficialStandings } from './championship-html.ts';
import { connect, enabledServers, type Server } from './db.ts';
import { fetchText } from './http.ts';
import { championshipSlug } from './legacy.ts';

const { values: args } = parseArgs({
	options: {
		full: { type: 'boolean', default: false },
		check: { type: 'boolean', default: false },
		'dry-run': { type: 'boolean', default: false },
		server: { type: 'string', multiple: true }
	}
});

try {
	process.loadEnvFile();
} catch {
	// No .env file: rely on the environment (e.g. GitHub Actions secrets).
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
	console.error('DATABASE_URL is not set.');
	process.exit(2);
}
const dry = args['dry-run'];
const sql = connect(databaseUrl);

type Known = { manager_id: string; championship_id: string; fingerprint: string | null };
type Candidate = {
	server: Server;
	id: string;
	name: string;
	progress: number;
	fingerprint: string;
};

/** Differences between our standings and Server Manager's page (empty: same). */
export function compareWithOfficial(scored: ScoredChampionship, html: string): string[] {
	const official = parseOfficialStandings(html);
	const multi = scored.classes.length > 1;
	const className = new Map(scored.classes.map((c) => [c.class_id, c.name]));
	const ours = scored.standings.map(
		(s) => `${multi ? `${className.get(s.class_id)} ` : ''}${s.driver_name}: ${s.points}`
	);
	const theirs = official.drivers.map(
		(s) => `${multi ? `${s.className} ` : ''}${s.name}: ${s.points}`
	);
	const issues: string[] = [];
	const a = new Set(ours);
	const b = new Set(theirs);
	const onlyOurs = ours.filter((x) => !b.has(x));
	const onlyTheirs = theirs.filter((x) => !a.has(x));
	if (onlyOurs.length || onlyTheirs.length)
		issues.push(
			`drivers: ours ${onlyOurs.slice(0, 5).join(', ') || '–'}; theirs ${onlyTheirs.slice(0, 5).join(', ') || '–'}`
		);
	// Team names that differ only in spaces are one team here, two there.
	const teams = new Map<string, number>();
	for (const t of official.teams) {
		const name = t.name.replace(/\s+/g, ' ').trim();
		teams.set(name, (teams.get(name) ?? 0) + t.points);
	}
	const teamDiffs = scored.teams.filter((t) => teams.get(t.team_name) !== t.points);
	if (teamDiffs.length || scored.teams.length !== teams.size)
		issues.push(
			`teams: ${teamDiffs.map((t) => `${t.team_name} ${t.points} (theirs ${teams.get(t.team_name) ?? '–'})`).join(', ') || `${scored.teams.length} vs ${teams.size}`}`
		);
	return issues;
}

async function candidates(servers: Server[], ignored: Set<string>): Promise<Candidate[]> {
	const out = new Map<string, Candidate>();
	for (const server of servers) {
		let list;
		try {
			list = parseChampionshipList(await fetchText(`${server.base_url}/championships`));
		} catch (e) {
			console.warn(`${server.slug}: championship list failed: ${(e as Error).message}`);
			continue;
		}
		for (const c of list) {
			// Without progress there are no results yet: templates and championships still in sign-up.
			if (c.progress <= 0 || ignored.has(c.id) || out.has(c.id)) continue;
			out.set(c.id, {
				server,
				id: c.id,
				name: c.name,
				progress: c.progress,
				fingerprint: `${c.progress}|${c.events}|${c.classes}|${c.entrants}`
			});
		}
	}
	return [...out.values()];
}

function day(iso: string | null): string | null {
	return iso ? new Date(iso).toISOString().slice(0, 10) : null;
}

async function uniqueSlug(tx: ISql, name: string): Promise<string> {
	const base = championshipSlug(name, 1);
	for (let n = 1; ; n++) {
		const slug = n === 1 ? base : `${base}-${n}`;
		const [taken] = await tx`select 1 from public.championships where slug = ${slug}`;
		if (!taken) return slug;
	}
}

async function save(tx: ISql, cand: Candidate, s: ScoredChampionship, known: Known | undefined) {
	const status = s.progress >= 100 ? 'finished' : 'running';
	const dates = s.rounds.map((r) => r.completed_at ?? r.scheduled_at).filter(Boolean) as string[];
	const start = dates.length ? day(dates.reduce((a, b) => (a < b ? a : b))) : null;
	const end =
		s.progress >= 100 && dates.length ? day(dates.reduce((a, b) => (a > b ? a : b))) : null;

	let id = known?.championship_id;
	if (!id) {
		const [row] = await tx<{ id: string }[]>`
			insert into public.championships ${tx({
				slug: await uniqueSlug(tx, s.name),
				name: s.name,
				season: 1,
				server_id: cand.server.id,
				status,
				start_date: start,
				end_date: end,
				round_count: s.rounds.length || null,
				ignore_worst_rounds: s.ignore_worst_rounds
			})}
			returning id`;
		id = row!.id;
	} else {
		await tx`
			update public.championships set
				status = ${status},
				round_count = ${s.rounds.length || null},
				start_date = coalesce(${start}::date, start_date),
				end_date = coalesce(${end}::date, end_date),
				server_id = coalesce(server_id, ${cand.server.id}),
				ignore_worst_rounds = ${s.ignore_worst_rounds}
			where id = ${id}`;
	}

	await tx`
		insert into public.championship_manager_ids ${tx({
			manager_id: s.manager_id,
			championship_id: id,
			server_id: cand.server.id,
			name: cand.name,
			progress: cand.progress,
			fingerprint: cand.fingerprint,
			manager_updated_at: s.updated_at,
			synced_at: new Date()
		})}
		on conflict (manager_id) do update set
			server_id = excluded.server_id, name = excluded.name, progress = excluded.progress,
			fingerprint = excluded.fingerprint, manager_updated_at = excluded.manager_updated_at,
			synced_at = excluded.synced_at`;

	for (const table of [
		'championship_classes',
		'championship_rounds',
		'championship_results',
		'championship_standings',
		'championship_team_standings',
		'championship_entries'
	])
		await tx`delete from ${tx(`public.${table}`)} where championship_id = ${id}`;

	const insert = async (table: string, rows: object[]) => {
		for (let i = 0; i < rows.length; i += 500)
			await tx`insert into ${tx(`public.${table}`)} ${tx(rows.slice(i, i + 500))}`;
	};

	await insert(
		'championship_classes',
		s.classes.map((c) => ({ championship_id: id, ...c }))
	);
	await insert(
		'championship_rounds',
		s.rounds.map((r) => ({ championship_id: id, ...r, sessions: tx.json(r.sessions) }))
	);
	await insert(
		'championship_entries',
		s.entries.map((e) => ({
			championship_id: id,
			...e,
			team_name: e.team_name?.slice(0, 100) ?? null,
			race_number: e.race_number != null && e.race_number <= 999 ? e.race_number : null
		}))
	);

	// Link results to the imported sessions (the original when it was imported twice).
	const files = [...new Set(s.results.map((r) => r.session_file).filter(Boolean))] as string[];
	const sessionIds = new Map<string, string>();
	if (files.length) {
		const rows = await tx<{ file_name: string; id: string }[]>`
			select file_name, coalesce(duplicate_of, id) as id from public.sessions
			where server_id = ${cand.server.id} and file_name in ${tx(files)}`;
		for (const r of rows) sessionIds.set(r.file_name, r.id);
	}
	await insert(
		'championship_results',
		s.results.map((r) => ({
			championship_id: id,
			...r,
			session_id: r.session_file ? (sessionIds.get(r.session_file) ?? null) : null
		}))
	);
	await insert(
		'championship_standings',
		s.standings.map((r) => ({
			championship_id: id,
			...r,
			round_points: tx.json(r.round_points)
		}))
	);
	await insert(
		'championship_team_standings',
		s.teams.map((t) => ({ championship_id: id, ...t }))
	);
	return { id, created: !known, linked: sessionIds.size, files: files.length };
}

async function main() {
	const servers = await enabledServers(sql, args.server);
	const ignored = new Set(
		(
			await sql<
				{ manager_id: string }[]
			>`select manager_id from public.championship_manager_ignored`
		).map((r) => r.manager_id)
	);
	const known = new Map(
		(
			await sql<Known[]>`
				select manager_id, championship_id::text as championship_id, fingerprint
				from public.championship_manager_ids`
		).map((k) => [k.manager_id, k])
	);
	// A championship with two Server Manager ids would have its rounds overwritten by each.
	const shared = await sql<{ championship_id: string }[]>`
		select championship_id::text as championship_id from public.championship_manager_ids
		group by championship_id having count(*) > 1`;
	const skipShared = new Set(shared.map((s) => s.championship_id));

	const list = await candidates(servers, ignored);
	console.log(`${list.length} championships with results on ${servers.length} servers`);

	let synced = 0;
	let unchanged = 0;
	let failed = 0;
	for (const cand of list) {
		const k = known.get(cand.id);
		if (k && skipShared.has(k.championship_id)) {
			console.warn(`skip ${cand.name}: its championship has several Server Manager ids`);
			continue;
		}
		if (!args.full && k?.fingerprint === cand.fingerprint && cand.progress >= 100) {
			unchanged++;
			continue;
		}
		try {
			const exported = JSON.parse(
				await fetchText(`${cand.server.base_url}/championship/${cand.id}/export`)
			) as AcsmChampionship;
			const scored = scoreChampionship(exported);
			const label = `${cand.server.slug} ${scored.name} (${scored.rounds.length} rounds, ${scored.results.length} results, ${scored.standings.length} drivers)`;

			if (args.check) {
				const html = await fetchText(`${cand.server.base_url}/championship/${cand.id}`);
				const issues = compareWithOfficial(scored, html);
				if (issues.length)
					console.warn(`  ! ${scored.name} differs from Server Manager: ${issues.join(' | ')}`);
			}
			if (dry) {
				console.log(`[dry run] ${k ? 'update' : 'create'} ${label}`);
				synced++;
				continue;
			}
			const out = await sql.begin((tx) => save(tx, cand, scored, k));
			console.log(
				`${out.created ? 'created' : 'updated'} ${label}; ${out.linked}/${out.files} sessions linked`
			);
			synced++;
		} catch (e) {
			failed++;
			console.error(`${cand.server.slug} ${cand.name}: ${(e as Error).message}`);
		}
	}
	console.log(`${synced} synced, ${unchanged} unchanged, ${failed} failed`);
	if (failed) process.exitCode = 1;
}

try {
	await main();
} finally {
	await sql.end();
}
