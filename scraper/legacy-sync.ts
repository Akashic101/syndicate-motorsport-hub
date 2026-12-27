/**
 * Copies ratings and achievements from the old Supabase project into this one.
 *
 *   bun run sync:legacy                    copy, then award automatic achievements
 *   bun run sync:legacy --dry-run       read everything, write nothing, report what would change
 *   bun run sync:legacy --championships also import championships (once; existing ones are kept)
 *   bun run sync:legacy --skip-icons    don't upload achievement icons (no storage key needed)
 *   bun run sync:legacy --no-award      copy only; leave automatic achievements to the next run
 *
 * The old project is only ever read, inside read-only transactions: nothing there is changed or
 * deleted. ELO and safety rating are calculated elsewhere and written to the old project, so this
 * runs every hour after the scrape and keeps driver_ratings and elo_changes as a mirror.
 *
 * Needs DATABASE_URL (this project) and DISCORD_DATABASE_URL (old project). Uploading icons also
 * needs SUPABASE_URL and SCRAPER_SUPABASE_SERVICE_ROLE_KEY.
 */
import { parseArgs } from 'node:util';
import postgres, { type ISql, type Sql } from 'postgres';
import { awardAchievements, connect } from './db.ts';
import { readBodyCapped } from './http.ts';
import {
	achievementRule,
	championshipLinks,
	championshipSlug,
	championshipStatus,
	normaliseCategory,
	type LegacyAchievement
} from './legacy.ts';
import { MAX_IMAGE_BYTES } from './limits.ts';

const ICON_TIMEOUT_MS = 30_000;

const { values: args } = parseArgs({
	options: {
		'dry-run': { type: 'boolean', default: false },
		championships: { type: 'boolean', default: false },
		'skip-icons': { type: 'boolean', default: false },
		'no-award': { type: 'boolean', default: false }
	}
});
const dry = args['dry-run'];

const newUrl = process.env.DATABASE_URL;
const oldUrl = process.env.DISCORD_DATABASE_URL;
if (!newUrl) throw new Error('DATABASE_URL is not set (this project)');
if (!oldUrl) throw new Error('DISCORD_DATABASE_URL is not set (old project, read only)');

const db = connect(newUrl);
const old = postgres(oldUrl, { max: 1, prepare: false, onnotice: () => {} });

/** Marker to roll back a dry run after the writes have been counted. */
class DryRun extends Error {}

type OldRating = {
	driver_guid: string;
	elo: number;
	start_elo: number | null;
	rank: number | null;
	percentile_rank: number | null;
	license: string;
	next_license: string | null;
	range_min: number | null;
	range_max: number | null;
	safety_rating: string | null;
	avg_contacts_per_minute: number | null;
	total_collisions_weighted: number | null;
	total_driving_time_minutes: number | null;
};
type OldEloChange = {
	id: string;
	driver_guid: string;
	date: Date;
	track: string;
	elo_change: string;
	platform: string;
};
type OldUnlock = { driver_guid: string; key: string; unlocked_at: Date };
type OldLink = { discordid: string; steamid64: string };
type OldChampionship = {
	name: string;
	description: string | null;
	season: number;
	start_date: Date | null;
	end_date: Date | null;
	round_count: number | null;
	status: string;
	sign_up_link: string | null;
	more_info: string | null;
	championship_id: string | null;
};

async function readOld() {
	// Read only: the old project stays exactly as it is.
	return old.begin('read only', async (s) => {
		const achievements = await s<LegacyAchievement[]>`
			select id::int as id, key, name, description, category, subcategory, threshold, level, hidden
			from public.achievements order by id`;
		const unlocks = await s<OldUnlock[]>`
			select da.driver_guid, a.key, min(coalesce(da.unlocked_at, da.created_at)) as unlocked_at
			from public.driver_achievements da
			join public.achievements a on a.id = da.achievement_id
			where da.driver_guid is not null
			group by da.driver_guid, a.key`;
		const ratings = await s<OldRating[]>`
			select d.driver_guid, d.elo::int as elo, dr.start_elo::int as start_elo, d.rank::int as rank,
				d.percentile_rank::int as percentile_rank, d.license, d.next_license,
				d.range_min::int as range_min, d.range_max::int as range_max, d.safety_rating,
				d.avg_contacts_per_minute::float as avg_contacts_per_minute,
				d.total_collisions_weighted::int as total_collisions_weighted,
				d.total_driving_time_minutes::int as total_driving_time_minutes
			from public.driver_data d
			left join public.drivers dr on dr.driver_guid = d.driver_guid
			where d.driver_guid is not null and d.elo is not null`;
		const eloChanges = await s<OldEloChange[]>`
			select id::text as id, driver_guid, date at time zone 'UTC' as date, track, elo_change::text as elo_change, coalesce(platform, 'AC') as platform
			from public.elo_changes where driver_guid is not null and date is not null`;
		const links = await s<OldLink[]>`select discordid, steamid64 from public.steam_discord_id_map`;
		const championships = await s<OldChampionship[]>`
			select name, description, season, start_date, end_date, round_count, status, sign_up_link, more_info,
				championship_id::text as championship_id
			from public.championships order by start_date nulls last, id`;
		return { achievements, unlocks, ratings, eloChanges, links, championships };
	});
}

async function uploadIcons(sql: Sql, keys: string[]) {
	const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
	const key =
		process.env.SCRAPER_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
	if (!url || !key) {
		console.log('Icons: SUPABASE_URL or service key missing, skipped');
		return;
	}
	const missing = await sql<{ key: string }[]>`
		select key from public.achievements where key in ${sql(keys)} and icon_url is null`;
	if (missing.length === 0) return;
	// sharp is loaded only here, so a run with --skip-icons doesn't need it.
	const { openImage } = await import('./image.ts');
	let uploaded = 0;
	for (const { key: k } of missing) {
		// The old site serves the icons from its storage bucket; it is only read here.
		const src = `https://syndicate-motorsport.com/api/storage-image?bucket=achievement_icons&key=${encodeURIComponent(k)}.png`;
		const res = await fetch(src, { signal: AbortSignal.timeout(ICON_TIMEOUT_MS) }).catch(
			(err: unknown) => err as Error
		);
		if (res instanceof Error || !res.ok) {
			console.warn(
				`  icon ${k}: ${res instanceof Error ? res.message : res.status} from the old site, skipped`
			);
			continue;
		}
		let webp: Buffer;
		try {
			webp = await openImage(await readBodyCapped(res, MAX_IMAGE_BYTES))
				.resize(256, 256, { fit: 'inside', withoutEnlargement: true })
				.webp({ quality: 85 })
				.toBuffer();
		} catch (err) {
			console.warn(`  icon ${k}: ${err instanceof Error ? err.message : String(err)}, skipped`);
			continue;
		}
		const path = `${k}.webp`;
		const put = await fetch(`${url}/storage/v1/object/achievements/${path}`, {
			method: 'POST',
			headers: { authorization: `Bearer ${key}`, 'content-type': 'image/webp', 'x-upsert': 'true' },
			body: new Uint8Array(webp),
			signal: AbortSignal.timeout(ICON_TIMEOUT_MS)
		});
		if (!put.ok) throw new Error(`Uploading icon ${k} failed: ${put.status} ${await put.text()}`);
		await sql`update public.achievements set icon_url = ${`${url}/storage/v1/object/public/achievements/${path}`} where key = ${k}`;
		uploaded++;
	}
	console.log(`Icons: uploaded ${uploaded} of ${missing.length} missing`);
}

async function main() {
	const data = await readOld();
	console.log(
		`Old project (read only): ${data.achievements.length} achievements, ${data.unlocks.length} unlocks, ` +
			`${data.ratings.length} ratings, ${data.eloChanges.length} ELO changes, ${data.links.length} Discord links, ` +
			`${data.championships.length} championships`
	);

	// An empty read means something is wrong with the old project: don't mirror that.
	if (data.ratings.length === 0 || data.eloChanges.length === 0 || data.achievements.length === 0)
		throw new Error(
			'The old project returned no ratings, ELO changes or achievements; nothing synced'
		);

	// Rows that wouldn't fit this project's checks fail the whole sync: list them up front.
	const problems = [
		...data.achievements
			.filter((a) => !/^[a-z0-9_]+$/.test(a.key))
			.map((a) => `achievement key "${a.key}"`),
		...data.ratings
			.filter((r) => !['Rookie', 'Bronze', 'Silver', 'Gold'].includes(r.license))
			.map((r) => `licence "${r.license}" for ${r.driver_guid}`),
		...data.ratings
			.filter(
				(r) =>
					(r.safety_rating != null && !'SABCDE'.includes(r.safety_rating)) || r.safety_rating === ''
			)
			.map((r) => `safety rating "${r.safety_rating}" for ${r.driver_guid}`),
		...data.eloChanges.filter((e) => !e.track).map((e) => `ELO change ${e.id} without a track`)
	];
	if (problems.length) throw new Error(`Old data doesn't fit:\n  ${problems.join('\n  ')}`);

	const [schema] = await db<{ ok: boolean }[]>`
		select to_regclass('public.driver_ratings') is not null and to_regclass('public.achievements') is not null as ok`;
	if (!schema?.ok) {
		if (!dry) throw new Error('This project has no rating tables yet: apply the migrations first');
		console.log(
			'[dry run] Old data read and checked; this project has no rating tables yet, so no writes were tried'
		);
		return;
	}

	const report: string[] = [];
	try {
		await db.begin(async (tx) => {
			// Mod changes on the admin page win: deleted achievements stay deleted, edited ones keep
			// their edits, and unlocks a mod took away aren't copied back.
			const removed = new Set(
				(await tx<{ key: string }[]>`select key from public.achievement_removals`).map((r) => r.key)
			);
			const revoked = new Set(
				(
					await tx<{ driver_guid: string; achievement_key: string }[]>`
						select driver_guid, achievement_key from public.driver_achievement_revocations`
				).map((r) => `${r.driver_guid}|${r.achievement_key}`)
			);

			// Achievement definitions: names and rules follow the old project; icons stay as uploaded.
			const defs = data.achievements
				.filter((a) => !removed.has(a.key))
				.map((a) => ({
					key: a.key,
					name: a.name,
					description: a.description ?? '',
					category: normaliseCategory(a.category),
					rule: achievementRule(a)?.rule ?? null,
					threshold: achievementRule(a)?.threshold ?? a.threshold,
					level: Math.min(4, Math.max(1, a.level ?? 1)),
					hidden: !!a.hidden,
					sort_order: a.id,
					legacy_id: a.id
				}));
			const d = defs.length
				? await tx`
				insert into public.achievements ${tx(defs)}
				on conflict (key) do update set
					name = excluded.name, description = excluded.description, category = excluded.category,
					rule = excluded.rule, threshold = excluded.threshold, level = excluded.level,
					hidden = excluded.hidden, sort_order = excluded.sort_order, legacy_id = excluded.legacy_id
				where achievements.edited_at is null
					and (achievements.name, achievements.description, achievements.category, achievements.rule,
					achievements.threshold, achievements.level, achievements.hidden)
					is distinct from (excluded.name, excluded.description, excluded.category, excluded.rule,
					excluded.threshold, excluded.level, excluded.hidden)`
				: { count: 0 };
			report.push(`achievements: ${d.count} added or changed`);

			// Unlocks: added, never removed (an unlock stays even if the old project drops it).
			const unlocks = data.unlocks.filter(
				(u) => !removed.has(u.key) && !revoked.has(`${u.driver_guid}|${u.key}`)
			);
			let added = 0;
			for (let i = 0; i < unlocks.length; i += 1000) {
				const rows = unlocks.slice(i, i + 1000).map((u) => ({
					driver_guid: u.driver_guid,
					achievement_key: u.key,
					unlocked_at: u.unlocked_at,
					source: 'legacy'
				}));
				added += (
					await tx`insert into public.driver_achievements ${tx(rows)} on conflict do nothing`
				).count;
			}
			report.push(`unlocks: ${added} copied`);

			// Ratings and ELO history: an exact mirror of the old project.
			const ratings = data.ratings.map((r) => ({ ...r, synced_at: new Date() }));
			const r = ratings.length
				? await tx`
					insert into public.driver_ratings ${tx(ratings)}
					on conflict (driver_guid) do update set
						elo = excluded.elo, start_elo = excluded.start_elo, rank = excluded.rank,
						percentile_rank = excluded.percentile_rank, license = excluded.license,
						next_license = excluded.next_license, range_min = excluded.range_min,
						range_max = excluded.range_max, safety_rating = excluded.safety_rating,
						avg_contacts_per_minute = excluded.avg_contacts_per_minute,
						total_collisions_weighted = excluded.total_collisions_weighted,
						total_driving_time_minutes = excluded.total_driving_time_minutes,
						synced_at = excluded.synced_at`
				: { count: 0 };
			const gone = await tx`
				delete from public.driver_ratings
				where driver_guid <> all(${data.ratings.map((x) => x.driver_guid)}::text[])`;
			report.push(`ratings: ${r.count} synced, ${gone.count} removed (no longer rated)`);

			let elo = 0;
			for (let i = 0; i < data.eloChanges.length; i += 2000) {
				const rows = data.eloChanges.slice(i, i + 2000);
				elo += (
					await tx`
						insert into public.elo_changes ${tx(rows)}
						on conflict (id) do update set
							driver_guid = excluded.driver_guid, date = excluded.date, track = excluded.track,
							elo_change = excluded.elo_change, platform = excluded.platform
						where (elo_changes.driver_guid, elo_changes.date, elo_changes.track, elo_changes.elo_change, elo_changes.platform)
							is distinct from (excluded.driver_guid, excluded.date, excluded.track, excluded.elo_change, excluded.platform)`
				).count;
			}
			const eloGone = await tx`
				delete from public.elo_changes where id <> all(${data.eloChanges.map((e) => e.id)}::bigint[])`;
			report.push(`ELO changes: ${elo} added or changed, ${eloGone.count} removed`);

			// Discord ↔ Steam links confirmed in the old project: used on first sign-in.
			const links = data.links
				.filter((l) => /^\d+$/.test(l.discordid) && /^7656119\d{10}$/.test(l.steamid64))
				.map((l) => ({ discord_id: l.discordid, steam_guid: l.steamid64 }));
			const ln = links.length
				? await tx`insert into public.legacy_steam_links ${tx(links)} on conflict do nothing`
				: { count: 0 };
			report.push(`Discord links: ${ln.count} new of ${links.length}`);

			if (args.championships) await importChampionships(tx, data.championships, report);

			// Threshold achievements earned with this project's numbers.
			const awarded = args['no-award'] ? [] : await awardAchievements(tx);
			report.push(`automatic achievements: ${awarded.length} new unlocks`);
			for (const a of awarded.slice(0, 20))
				report.push(`  + ${a.achievement_key} for ${a.driver_guid}`);
			if (awarded.length > 20) report.push(`  … and ${awarded.length - 20} more`);

			if (dry) throw new DryRun();
		});
	} catch (e) {
		if (!(e instanceof DryRun)) throw e;
	}

	console.log(`${dry ? '[dry run, nothing written] ' : ''}This project:`);
	for (const line of report) console.log(`  ${line}`);

	if (!dry && !args['skip-icons'])
		await uploadIcons(
			db,
			data.achievements.map((a) => a.key)
		);
}

async function importChampionships(tx: ISql, rows: OldChampionship[], report: string[]) {
	let added = 0;
	for (const c of rows) {
		if (!c.championship_id) continue;
		const known =
			await tx`select 1 from public.championship_manager_ids where manager_id = ${c.championship_id}`;
		if (known.length) continue;

		// Dates that run backwards can't be trusted: keep the start, leave the end for the admin.
		const start = c.start_date;
		let end = c.end_date;
		if (start && end && end < start) {
			report.push(
				`  ! ${c.name} (season ${c.season}): end ${end.toISOString().slice(0, 10)} is before start, end left empty`
			);
			end = null;
		}
		const [row] = await tx<{ id: number }[]>`
			insert into public.championships ${tx({
				slug: championshipSlug(c.name, c.season),
				name: c.name,
				season: c.season,
				description: c.description,
				start_date: start,
				end_date: end,
				round_count: c.round_count,
				status: championshipStatus(c.status),
				...championshipLinks(c.sign_up_link, c.more_info)
			})}
			on conflict (slug) do update set slug = excluded.slug
			returning id`;
		if (!row) continue;
		await tx`insert into public.championship_manager_ids ${tx({ manager_id: c.championship_id, championship_id: row.id })}
			on conflict do nothing`;
		// The server it mostly ran on, from the results.
		await tx`
			update public.championships c set server_id = s.server_id
			from (
				select mode() within group (order by server_id) as server_id
				from public.sessions where championship_id = ${c.championship_id}
			) s
			where c.id = ${row.id} and c.server_id is null and s.server_id is not null`;
		added++;
	}
	report.push(`championships: ${added} imported`);

	const unknown = await tx<
		{ championship_id: string; sessions: number; first: Date; last: Date; event: string }[]
	>`
		select s.championship_id, count(*)::int as sessions, min(s.date) as first, max(s.date) as last,
			mode() within group (order by s.event_name) as event
		from public.sessions s
		where s.championship_id is not null and s.duplicate_of is null
			and not exists (select 1 from public.championship_manager_ids m where m.manager_id = s.championship_id)
		group by 1 order by 2 desc`;
	if (unknown.length) {
		report.push(`championship ids in the results without a championship (${unknown.length}):`);
		for (const u of unknown)
			report.push(
				`  ? ${u.championship_id}: ${u.sessions} sessions, ${u.first.toISOString().slice(0, 10)} – ${u.last.toISOString().slice(0, 10)}, e.g. "${u.event}"`
			);
	}
}

try {
	await main();
} catch (e) {
	console.error(e);
	process.exitCode = 1;
} finally {
	await Promise.all([db.end(), old.end()]);
}
