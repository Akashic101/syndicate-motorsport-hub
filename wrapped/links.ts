import { existsSync, readFileSync } from 'node:fs';
import type { Sql } from 'postgres';

/**
 * Steam GUID → Discord ID links, from two sources:
 *  1. Links members confirmed themselves (site accounts, then the old project's links; see
 *     loadRegisteredLinks). These win over everything else.
 *  2. The reviewed match file (.cache/wrapped/discord-matches.tsv): rows marked "high" or
 *     "confirmed" with a discord_id, for drivers without a registered link.
 */
export const isSteamId = (v: string) => /^\d{17}$/.test(v);
/** Discord IDs are 17–20 digits; four trailing zeros is the tell-tale of Excel rounding. */
export const isDiscordId = (v: string) => /^\d{17,20}$/.test(v) && !/0000$/.test(v);

export function loadDiscordLinks(file = '.cache/wrapped/discord-matches.tsv'): Map<string, string> {
	const links = new Map<string, string>();
	if (!existsSync(file)) return links;
	const [header, ...rows] = readFileSync(file, 'utf8').trim().split('\n');
	const cols = header!.split('\t');
	const at = (name: string) => cols.indexOf(name);
	for (const row of rows) {
		const f = row.split('\t');
		const confidence = f[at('confidence')]?.trim().toLowerCase();
		const guid = f[at('driver_guid')]?.trim();
		const discordId = f[at('discord_id')]?.trim();
		if (
			!guid ||
			!discordId ||
			(confidence !== 'high' && confidence !== 'confirmed' && confidence !== 'registered')
		)
			continue;
		// Spreadsheets turn long IDs into 5.90311E+17 or round off the last digits: refuse those.
		if (!isSteamId(guid) || !isDiscordId(discordId)) {
			console.warn(
				`Skipping link ${guid} → ${discordId}: not a valid Steam/Discord ID (spreadsheet formatting?)`
			);
			continue;
		}
		links.set(guid, discordId);
	}
	return links;
}

/**
 * Links members confirmed themselves: accounts on the site (signed in with Discord, Steam
 * linked), then the old project's links (legacy_steam_links, mirrored by sync:legacy) for
 * drivers who haven't signed in yet.
 */
export async function loadRegisteredLinks(sql: Sql): Promise<Map<string, string>> {
	const rows = await sql<{ steam: string; discord: string }[]>`
		select steam_guid steam, discord_id discord from public.accounts where steam_guid is not null
		union all
		select l.steam_guid, l.discord_id from public.legacy_steam_links l
		where not exists (
			select 1 from public.accounts a where a.steam_guid = l.steam_guid or a.discord_id = l.discord_id)`;
	const links = new Map<string, string>();
	for (const r of rows) {
		// Straight from the database, so no Excel rounding: trailing zeros are a real ID here.
		if (isSteamId(r.steam) && /^\d{17,20}$/.test(r.discord)) links.set(r.steam, r.discord);
		else console.warn(`Skipping registered link ${r.steam} → ${r.discord}: not a valid ID`);
	}
	return links;
}

/** Registered links first, then reviewed name matches for everyone else. */
export async function loadAllDiscordLinks(sql: Sql): Promise<Map<string, string>> {
	const links = loadDiscordLinks();
	const registered = await loadRegisteredLinks(sql);
	let replaced = 0;
	for (const [guid, discordId] of registered) {
		if (links.has(guid) && links.get(guid) !== discordId) replaced++;
		links.set(guid, discordId);
	}
	console.log(
		`Discord links: ${registered.size} registered (${replaced} replaced a name match), ${links.size} total`
	);
	return links;
}
