import { error } from '@sveltejs/kit';
import { writer } from '#lib/server/admin.ts';
import { WRAPPED_BUCKET, WRAPPED_YEAR } from '#lib/wrapped.ts';
import type { PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export interface WrappedRow {
	guid: string;
	name: string;
	discord: string | null;
	/** Signed in with Discord and Steam linked: they can open their Wrapped. */
	canOpen: boolean;
	firstSeen: string | null;
	lastSeen: string | null;
	views: number;
	cardsSeen: number;
	cardsTotal: number | null;
	finished: boolean;
}

/** Every driver folder in the Wrapped bucket for the year (the drivers who have a Wrapped). */
async function wrappedGuids(db: ReturnType<typeof writer>, year: number): Promise<string[]> {
	const guids: string[] = [];
	for (let offset = 0; ; offset += 1000) {
		const { data, error: err } = await db.storage
			.from(WRAPPED_BUCKET)
			.list(String(year), { limit: 1000, offset });
		if (err) error(500, `Couldn't list the Wrapped files: ${err.message}`);
		guids.push(...data.filter((f) => /^\d{17}$/.test(f.name)).map((f) => f.name));
		if (data.length < 1000) return guids;
	}
}

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const db = writer();
	const year = WRAPPED_YEAR;
	const [guids, views] = await Promise.all([
		wrappedGuids(db, year),
		db.from('wrapped_views').select('*').eq('year', year)
	]);
	if (views.error) error(500, `Couldn't load Wrapped views: ${views.error.message}`);
	const all = [...new Set([...guids, ...views.data.map((v) => v.steam_guid)])];

	const [drivers, settings, accounts] = await Promise.all([
		db.from('drivers').select('guid, name').in('guid', all),
		db.from('driver_settings').select('steam_guid, display_name').in('steam_guid', all),
		db.from('accounts').select('steam_guid, discord_name').in('steam_guid', all)
	]);
	const names = new Map((drivers.data ?? []).map((d) => [d.guid, d.name]));
	const display = new Map(
		(settings.data ?? []).map((d) => [d.steam_guid, d.display_name?.trim() || null])
	);
	const discord = new Map((accounts.data ?? []).map((a) => [a.steam_guid, a.discord_name]));
	const seen = new Map(views.data.map((v) => [v.steam_guid, v]));

	const rows: WrappedRow[] = all.map((guid) => {
		const v = seen.get(guid);
		return {
			guid,
			name: display.get(guid) ?? names.get(guid) ?? guid,
			discord: discord.get(guid) ?? null,
			canOpen: discord.has(guid),
			firstSeen: v?.first_seen_at ?? null,
			lastSeen: v?.last_seen_at ?? null,
			views: v?.views ?? 0,
			cardsSeen: v?.cards_seen ?? 0,
			cardsTotal: v?.cards_total ?? null,
			finished: !!v?.finished_at
		};
	});
	rows.sort(
		(a, b) => (b.lastSeen ?? '').localeCompare(a.lastSeen ?? '') || a.name.localeCompare(b.name)
	);
	return { year, rows };
};
