import { error, fail } from '@sveltejs/kit';
import { modName, reader, writer } from '#lib/server/admin.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

interface Candidate {
	driver_guid: string;
	achievement_key: string;
	value: number;
}

/** Automatic achievements drivers have reached but don't have (and weren't refused). */
async function candidates(): Promise<Candidate[]> {
	const { data, error: err } = await writer().rpc('achievement_candidates');
	if (err) error(500, `The check failed: ${err.message}`);
	return data;
}

const pairKey = (guid: string, key: string) => `${guid}|${key}`;

/** The picked pairs that are still missing (all of them for "all"). */
async function picked(request: Request): Promise<Candidate[]> {
	const form = await request.formData();
	const current = await candidates();
	if (form.get('all') === '1') return current;
	const picks = new Set(form.getAll('pick').filter((p) => typeof p === 'string'));
	return current.filter((c) => picks.has(pairKey(c.driver_guid, c.achievement_key)));
}

export const load: PageServerLoad = async () => {
	const list = await candidates();
	const guids = [...new Set(list.map((c) => c.driver_guid))];
	const [drivers, achievements] = await Promise.all([
		guids.length
			? reader().from('driver_stats').select('guid, name').in('guid', guids)
			: { data: [] as { guid: string; name: string }[] },
		reader().from('achievements').select('key, name, rule, threshold, icon_url, sort_order')
	]);
	const names = new Map((drivers.data ?? []).map((d) => [d.guid, d.name]));
	const defs = new Map((achievements.data ?? []).map((a) => [a.key, a]));

	return {
		candidates: list
			.map((c) => {
				const a = defs.get(c.achievement_key);
				return {
					id: pairKey(c.driver_guid, c.achievement_key),
					driver_guid: c.driver_guid,
					driver_name: names.get(c.driver_guid) ?? c.driver_guid,
					key: c.achievement_key,
					name: a?.name ?? c.achievement_key,
					icon_url: a?.icon_url ?? null,
					rule: a?.rule ?? null,
					threshold: a?.threshold ?? null,
					value: Number(c.value),
					sort: a?.sort_order ?? 0
				};
			})
			.sort((a, b) => a.driver_name.localeCompare(b.driver_name) || a.sort - b.sort)
	};
};

export const actions: Actions = {
	/** Hands out the picked achievements now. */
	award: async ({ request, locals }) => {
		const list = await picked(request);
		if (!list.length) return fail(400, { message: 'Pick at least one.' });
		const { data, error: err } = await writer().rpc('admin_award_achievements', {
			p_guids: list.map((c) => c.driver_guid),
			p_keys: list.map((c) => c.achievement_key),
			p_source: 'auto',
			p_by: (await modName(locals)) ?? ''
		});
		if (err) return fail(500, { message: `Awarding failed: ${err.message}` });
		return { awarded: data };
	},

	/** Refuses the picked ones: the hourly scrape won't hand them out either. */
	refuse: async ({ request, locals }) => {
		const list = await picked(request);
		if (!list.length) return fail(400, { message: 'Pick at least one.' });
		const by = await modName(locals);
		const { error: err } = await writer()
			.from('driver_achievement_revocations')
			.upsert(
				list.map((c) => ({
					driver_guid: c.driver_guid,
					achievement_key: c.achievement_key,
					revoked_by: by,
					revoked_at: new Date().toISOString()
				}))
			);
		if (err) return fail(500, { message: `Saving failed: ${err.message}` });
		return { refused: list.length };
	}
};
