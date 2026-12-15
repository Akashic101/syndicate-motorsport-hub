/**
 * Generates "Syndicate Wrapped" cards per driver.
 *
 *   bun run wrapped --driver Akashic            one driver (name or Steam GUID)
 *   bun run wrapped                                every driver who drove in the period
 *   options: --year 2026 --until 2026-12-14 --out .cache/wrapped/out --stats-only
 *
 * Reads DATABASE_URL (results) and DISCORD_DATABASE_URL (Discord project, read-only).
 * Nothing is uploaded yet: images are written to --out/<year>/<guid>/.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { parseArgs } from 'node:util';
import { prettyName } from '../src/lib/format.ts';
import { buildCards } from './cards/cards.ts';
import { comparisons, loadCommunity, personality } from './community.ts';
import { configFor, SINGLE_DRIVER } from './config.ts';
import { connectUrl, redact } from './db.ts';
import { loadAllDiscordLinks } from './links.ts';
import { launch, renderCards } from './render.ts';
import { levelFor } from '../src/lib/levels.ts';
import { discordStats, racingStats, ratingStats, xpStats } from './stats.ts';

if (existsSync('.env')) loadEnvFile('.env');

const { values } = parseArgs({
	options: {
		year: { type: 'string', default: '2026' },
		until: { type: 'string' },
		driver: { type: 'string', multiple: true },
		out: { type: 'string', default: '.cache/wrapped/out' },
		'stats-only': { type: 'boolean', default: false }
	}
});

const year = Number(values.year);
const cfg = configFor(year, values.until ?? `${year}-12-14`);
const results = connectUrl('DATABASE_URL', process.env.DATABASE_URL);
const discord = process.env.DISCORD_DATABASE_URL
	? connectUrl('DISCORD_DATABASE_URL', process.env.DISCORD_DATABASE_URL)
	: null;

async function driversToRender(): Promise<{ guid: string; name: string }[]> {
	const from = results`(${cfg.from}::date::timestamp at time zone ${cfg.timeZone})`;
	const until = results`(${cfg.until}::date::timestamp at time zone ${cfg.timeZone})`;
	const rows = await results`
		select d.guid, d.name from drivers d
		where d.guid ~ ${SINGLE_DRIVER} and exists (select 1 from results r join sessions s on s.id = r.session_id
			where r.driver_guid = d.guid and s.duplicate_of is null and s.date >= ${from} and s.date < ${until})
		order by d.name`;
	const all = rows
		.map((r) => ({ guid: r.guid as string, name: r.name as string }))
		.filter((d) => !cfg.ignoredNames.test(d.name.trim()));
	if (!values.driver?.length) return all;
	const wanted = values.driver.map((w) => w.toLowerCase());
	const picked = all.filter(
		(d) => wanted.includes(d.guid) || wanted.includes(d.name.toLowerCase())
	);
	if (picked.length === 0)
		throw new Error(
			`No driver matching ${values.driver.join(', ')} drove between ${cfg.from} and ${cfg.until}`
		);
	return picked;
}

async function main() {
	const links = await loadAllDiscordLinks(discord);
	const drivers = await driversToRender();
	// Discord ID → driver name, so another member shows up under the name people race with.
	const linkedNames = await results<
		{ guid: string; name: string }[]
	>`select guid, name from drivers where guid = any(${[...links.keys()]})`;
	const discordNames = new Map(linkedNames.map((d) => [links.get(d.guid)!, d.name]));
	// Everyone's numbers once, for rankings and personalities.
	const everyone = await loadCommunity(results, cfg);
	console.log(
		`Wrapped ${year}: ${drivers.length} driver(s), racing ${cfg.from} – ${cfg.until} (exclusive), ${links.size} Discord links`
	);
	const browser = values['stats-only'] ? null : await launch();
	try {
		for (const [i, d] of drivers.entries()) {
			const t0 = Date.now();
			const racing = await racingStats(results, cfg, d.guid, prettyName);
			if (!racing) continue;
			const rating = discord ? await ratingStats(discord, cfg, d.guid) : null;
			const discordId = links.get(d.guid);
			const disc =
				discord && discordId
					? await discordStats(discord, cfg, discordId, (id) => discordNames.get(id))
					: null;
			const dir = resolve(join(values.out, String(year), d.guid));
			await mkdir(dir, { recursive: true });
			const me = everyone.find((m) => m.guid === d.guid);
			const community = me
				? { comparisons: comparisons(everyone, me), personality: personality(everyone, me) }
				: null;
			const xp = await xpStats(results, cfg, d.guid, levelFor);
			const data = { cfg, racing, rating, discord: disc, community, xp };
			await writeFile(
				join(dir, 'stats.json'),
				JSON.stringify(
					{
						...data,
						cfg: {
							...cfg,
							hiddenChannels: String(cfg.hiddenChannels),
							ignoredNames: String(cfg.ignoredNames)
						}
					},
					null,
					2
				)
			);
			const files = browser ? await renderCards(browser, buildCards(data), dir) : [];
			console.log(
				`[${i + 1}/${drivers.length}] ${d.name}: ${files.length} images${disc ? '' : ' (no Discord)'} in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${dir}`
			);
		}
	} finally {
		await browser?.close();
	}
}

try {
	await main();
} catch (e) {
	console.error(
		redact(
			e instanceof Error ? (e.stack ?? e.message) : String(e),
			process.env.DATABASE_URL,
			process.env.DISCORD_DATABASE_URL
		)
	);
	process.exitCode = 1;
} finally {
	await results.end();
	await discord?.end();
}
