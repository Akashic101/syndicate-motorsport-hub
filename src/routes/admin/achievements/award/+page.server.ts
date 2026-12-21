import { error, fail } from '@sveltejs/kit';
import { isSteamId } from '#lib/championships.ts';
import { adminClient } from '#lib/server/auth.ts';
import { modName, writer } from '#lib/server/admin.ts';
import { fetchAll } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

/** `%`, `_` and `\` match literally in an ilike pattern. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function driverNames(guids: string[]): Promise<Map<string, string>> {
	if (!guids.length) return new Map();
	const { data } = await supabase
		.from('driver_stats')
		.select('guid, name')
		.in('guid', [...new Set(guids)]);
	return new Map((data ?? []).map((d) => [d.guid, d.name]));
}

export const load: PageServerLoad = async ({ url }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	const guid = url.searchParams.get('driver') ?? '';

	const [achievements, recent, matches, driver, unlocks, drivers] = await Promise.all([
		supabase
			.from('achievements')
			.select('key, name, description, category, level, hidden, rule, threshold, icon_url')
			.order('sort_order')
			.order('key'),
		supabase
			.from('driver_achievements')
			.select('driver_guid, achievement_key, unlocked_at, awarded_by')
			.eq('source', 'admin')
			.order('unlocked_at', { ascending: false })
			.limit(15),
		q.length >= 2
			? isSteamId(q)
				? supabase.from('driver_stats').select('guid, name, races').eq('guid', q)
				: supabase
						.from('driver_stats')
						.select('guid, name, races')
						.ilike('name', `%${likeEscape(q)}%`)
						.order('races', { ascending: false, nullsFirst: false })
						.limit(20)
			: null,
		isSteamId(guid)
			? supabase.from('driver_stats').select('guid, name, races').eq('guid', guid).maybeSingle()
			: null,
		isSteamId(guid)
			? supabase
					.from('driver_achievements')
					.select('achievement_key, unlocked_at, source, awarded_by')
					.eq('driver_guid', guid)
			: null,
		// Everyone, for the picker's suggestions while typing.
		fetchAll((from, to) =>
			supabase
				.from('driver_stats')
				.select('guid, name, nation, races')
				.order('guid')
				.range(from, to)
		)
	]);
	for (const r of [achievements, recent, matches, driver, unlocks])
		if (r?.error) error(500, `Couldn't load achievements: ${r.error.message}`);

	// Take-aways aren't public: read with the service role.
	const db = adminClient();
	const revoked =
		db && isSteamId(guid)
			? ((
					await db
						.from('driver_achievement_revocations')
						.select('achievement_key, revoked_at, revoked_by')
						.eq('driver_guid', guid)
				).data ?? [])
			: [];

	const names = await driverNames((recent.data ?? []).map((r) => r.driver_guid));
	return {
		q,
		drivers: drivers.map((d) => ({
			guid: d.guid,
			name: d.name ?? d.guid,
			nation: d.nation,
			races: d.races ?? 0
		})),
		achievements: achievements.data ?? [],
		matches: matches?.data ?? null,
		driver: driver?.data ?? null,
		unlocks: unlocks?.data ?? [],
		revoked,
		recent: (recent.data ?? []).map((r) => ({
			...r,
			driver_name: names.get(r.driver_guid) ?? r.driver_guid
		})),
		canWrite: !!adminClient()
	};
};

async function target(request: Request) {
	const form = await request.formData();
	const guid = form.get('driver');
	const key = form.get('key');
	if (typeof guid !== 'string' || !isSteamId(guid) || typeof key !== 'string' || !key) return null;
	return { guid, key };
}

export const actions: Actions = {
	/** Gives a driver an achievement by hand (also undoes an earlier take-away). */
	award: async ({ request, locals }) => {
		const t = await target(request);
		if (!t) return fail(400, { message: 'Pick a driver and an achievement.' });
		const db = writer();
		const { data: known } = await db
			.from('driver_stats')
			.select('guid')
			.eq('guid', t.guid)
			.maybeSingle();
		if (!known) return fail(400, { message: 'That driver has no results on our servers.' });

		const { data, error: err } = await db.rpc('admin_award_achievements', {
			p_guids: [t.guid],
			p_keys: [t.key],
			p_source: 'admin',
			p_by: (await modName(locals)) ?? ''
		});
		if (err?.code === '23503') return fail(400, { message: 'That achievement does not exist.' });
		if (err) return fail(500, { message: `Saving failed: ${err.message}` });
		if (!data) return fail(409, { message: 'The driver already has it.' });
		return { awarded: t.key };
	},

	/**
	 * Gives one achievement to several drivers at once: the picked ones plus any Steam ids
	 * pasted in (anywhere in the text). Drivers who already have it are skipped.
	 */
	awardMany: async ({ request, locals }) => {
		const form = await request.formData();
		const key = form.get('key');
		if (typeof key !== 'string' || !key)
			return fail(400, { many: true, message: 'Pick an achievement.' });
		const text = form.get('pasted');
		const pasted = (typeof text === 'string' ? text : '').match(/\b7656119\d{10}\b/g) ?? [];
		const guids = [...new Set([...form.getAll('driver').map(String), ...pasted].filter(isSteamId))];
		if (!guids.length) return fail(400, { many: true, message: 'Add at least one driver.' });
		if (guids.length > 500)
			return fail(400, { many: true, message: 'At most 500 drivers at once.' });

		const db = writer();
		const { data: known, error: knownErr } = await db
			.from('driver_stats')
			.select('guid')
			.in('guid', guids);
		if (knownErr) return fail(500, { many: true, message: `Saving failed: ${knownErr.message}` });
		const found = new Set((known ?? []).map((d) => d.guid));
		const valid = guids.filter((g) => found.has(g));
		const unknown = guids.filter((g) => !found.has(g));
		if (!valid.length)
			return fail(400, {
				many: true,
				message: 'None of these drivers has results on our servers.'
			});

		const { data, error: err } = await db.rpc('admin_award_achievements', {
			p_guids: valid,
			p_keys: valid.map(() => key),
			p_source: 'admin',
			p_by: (await modName(locals)) ?? ''
		});
		if (err?.code === '23503')
			return fail(400, { many: true, message: 'That achievement does not exist.' });
		if (err) return fail(500, { many: true, message: `Saving failed: ${err.message}` });
		return {
			many: true,
			awardedMany: { key, awarded: data ?? 0, already: valid.length - (data ?? 0), unknown }
		};
	},

	/**
	 * Takes an achievement away (any source). It's unpinned, and neither the hourly scrape nor
	 * the old site's sync gives it back until a mod awards it again.
	 */
	revoke: async ({ request, locals }) => {
		const t = await target(request);
		if (!t) return fail(400, { message: 'Pick a driver and an achievement.' });
		const { data, error: err } = await writer().rpc('admin_revoke_achievement', {
			p_guid: t.guid,
			p_key: t.key,
			p_by: (await modName(locals)) ?? ''
		});
		if (err) return fail(500, { message: `Taking it away failed: ${err.message}` });
		if (!data) return fail(400, { message: "The driver doesn't have it." });
		return { revoked: t.key };
	}
};
