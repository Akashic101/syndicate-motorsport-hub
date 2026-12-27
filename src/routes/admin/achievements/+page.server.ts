import { error, fail } from '@sveltejs/kit';
import { modName, reader, writer } from '#lib/server/admin.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export const load: PageServerLoad = async ({ url }) => {
	const [achievements, stats] = await Promise.all([
		reader()
			.from('achievements')
			.select(
				'key, name, description, category, level, hidden, rule, threshold, icon_url, sort_order, edited_at, edited_by'
			)
			.order('sort_order')
			.order('key'),
		reader().from('achievement_stats').select('key, unlocked')
	]);
	if (achievements.error) error(500, `Couldn't load achievements: ${achievements.error.message}`);
	const unlocked = new Map((stats.data ?? []).map((s) => [s.key, s.unlocked ?? 0]));
	return {
		achievements: achievements.data.map((a) => ({ ...a, unlocked: unlocked.get(a.key) ?? 0 })),
		/** Set after creating, editing or deleting one, for the message at the top. */
		done: url.searchParams.get('done'),
		name: url.searchParams.get('name')
	};
};

export const actions: Actions = {
	/** Shows or hides an achievement: hidden ones stay secret until unlocked. */
	hidden: async ({ request, locals }) => {
		const form = await request.formData();
		const key = form.get('key');
		if (typeof key !== 'string' || !key) return fail(400, { message: 'Pick an achievement.' });
		const hidden = form.get('hidden') === 'true';
		const { data, error: err } = await writer()
			.from('achievements')
			.update({ hidden, edited_at: new Date().toISOString(), edited_by: await modName(locals) })
			.eq('key', key)
			.select('name');
		if (err) return fail(500, { message: `Saving failed: ${err.message}` });
		if (!data.length) return fail(404, { message: 'That achievement no longer exists.' });
		return { toggled: { name: data[0].name, hidden } };
	}
};
