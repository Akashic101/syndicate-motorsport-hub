/**
 * Copies the Discord server's scheduled events (created by sesh) into calendar_events.
 *
 *   bun run sync:calendar               sync
 *   bun run sync:calendar --dry-run  fetch and report, write nothing
 *
 * Needs DATABASE_URL, DISCORD_BOT_TOKEN (a bot that is a member of the server) and
 * DISCORD_GUILD_ID. Events are keyed by their Discord id, so renamed or moved events update
 * their row. Fields set by hand (championship, track, cars) are never touched.
 */
import { parseArgs } from 'node:util';
import { connect } from './db.ts';
import {
	goneStatus,
	toCalendarRow,
	type DiscordScheduledEvent,
	type Series
} from './discord-events.ts';

const { values: args } = parseArgs({ options: { 'dry-run': { type: 'boolean', default: false } } });
const dry = args['dry-run'];

const databaseUrl = process.env.DATABASE_URL;
const token = process.env.DISCORD_BOT_TOKEN?.trim();
const guildId = process.env.DISCORD_GUILD_ID?.trim();
if (!databaseUrl) throw new Error('DATABASE_URL is not set');
if (!token)
	throw new Error('DISCORD_BOT_TOKEN is not set (a bot that is a member of the Discord server)');
if (!guildId || !/^\d+$/.test(guildId))
	throw new Error('DISCORD_GUILD_ID is not set (the server id)');

async function fetchScheduledEvents(retry = true): Promise<DiscordScheduledEvent[]> {
	const res = await fetch(
		`https://discord.com/api/v10/guilds/${guildId}/scheduled-events?with_user_count=true`,
		{
			headers: {
				authorization: `Bot ${token}`,
				'user-agent': 'DiscordBot (https://syndicate-motorsport.com, 1.0)'
			},
			signal: AbortSignal.timeout(20_000)
		}
	);
	if (res.status === 401)
		throw new Error('Discord refused the bot token (401): check DISCORD_BOT_TOKEN');
	if (res.status === 403 || res.status === 404)
		throw new Error(`Discord answered ${res.status}: is the bot a member of server ${guildId}?`);
	// Rate limited: wait as long as Discord asks (at most a minute) and try once more.
	if (res.status === 429 && retry) {
		const body = (await res.json().catch(() => ({}))) as { retry_after?: number };
		const header = Number(res.headers.get('retry-after'));
		const asked = body.retry_after ?? (Number.isFinite(header) && header > 0 ? header : 5);
		const wait = Math.min(60, Math.max(1, asked));
		console.log(`Discord: rate limited, retrying in ${wait.toFixed(1)} s`);
		await new Promise((r) => setTimeout(r, wait * 1000));
		return fetchScheduledEvents(false);
	}
	if (!res.ok) throw new Error(`Discord answered ${res.status}: ${await res.text()}`);
	return (await res.json()) as DiscordScheduledEvent[];
}

const sql = connect(databaseUrl);

class DryRun extends Error {}

async function main() {
	const events = await fetchScheduledEvents();
	const series = await sql<Series[]>`select id::int as id, name, aliases from public.race_series`;
	const rows = events.map((e) => toCalendarRow(e, series));
	console.log(`Discord: ${events.length} scheduled events`);

	const report: string[] = [];
	try {
		await sql.begin(async (tx) => {
			let changed = 0;
			for (const row of rows) {
				const r = await tx`
					insert into public.calendar_events ${tx({ ...row, raw: tx.json(row.raw as never) })}
					on conflict (source, source_id) do update set
						name = excluded.name, series_id = excluded.series_id, title = excluded.title,
						description = excluded.description, starts_at = excluded.starts_at,
						ends_at = excluded.ends_at, location = excluded.location, url = excluded.url,
						image_url = excluded.image_url, status = excluded.status,
						interested_count = excluded.interested_count, raw = excluded.raw,
						last_synced_at = now()
					returning (xmax = 0) as inserted`;
				if (r[0]?.inserted) report.push(`  + ${row.starts_at.slice(0, 16)} ${row.name}`);
				changed++;
			}
			report.unshift(`events: ${changed} synced, ${report.length} new`);

			// Events Discord no longer lists: finished if they started, otherwise deleted or cancelled.
			const listed = rows.map((r) => r.source_id);
			const missing = await tx<{ id: number; name: string; starts_at: Date }[]>`
				select id, name, starts_at from public.calendar_events
				where source = 'discord' and status in ('scheduled', 'active')
					and source_id <> all(${listed}::text[])`;
			for (const m of missing) {
				const status = goneStatus(m.starts_at);
				await tx`update public.calendar_events set status = ${status}, last_synced_at = now() where id = ${m.id}`;
				report.push(`  ${status === 'removed' ? '-' : '✓'} ${m.name} (${status})`);
			}
			if (dry) throw new DryRun();
		});
	} catch (e) {
		if (!(e instanceof DryRun)) throw e;
	}

	console.log(`${dry ? '[dry run, nothing written] ' : ''}Calendar:`);
	for (const line of report) console.log(`  ${line}`);
	if (dry)
		for (const r of rows)
			console.log(`    ${r.starts_at.slice(0, 16)} [${r.series_id ?? '-'}] ${r.title}`);
}

try {
	await main();
} catch (e) {
	console.error(e instanceof Error ? e.message : e);
	process.exitCode = 1;
} finally {
	await sql.end({ timeout: 5 });
}
