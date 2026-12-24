import { error, fail, redirect } from '@sveltejs/kit';
import {
	ICON_TYPES,
	formValues,
	iconProblem,
	parseAchievementForm
} from '#lib/admin-achievements.ts';
import { adminAchievementsHref } from '#lib/links.ts';
import { modName, reader, uploadIcon, writer } from '#lib/server/admin.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export const load: PageServerLoad = async ({ params }) => {
	const [achievement, stats] = await Promise.all([
		reader()
			.from('achievements')
			.select(
				'key, name, description, category, level, hidden, rule, threshold, icon_url, sort_order, edited_at, edited_by, legacy_id'
			)
			.eq('key', params.key)
			.maybeSingle(),
		reader().from('achievement_stats').select('unlocked').eq('key', params.key).maybeSingle()
	]);
	if (achievement.error) error(500, `Couldn't load it: ${achievement.error.message}`);
	if (!achievement.data) error(404, 'No such achievement');
	return { achievement: achievement.data, unlocked: stats.data?.unlocked ?? 0 };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const form = await request.formData();
		form.set('key', params.key); // the key never changes
		const values = formValues(form);
		const parsed = parseAchievementForm(form);
		if (!parsed.ok) return fail(400, { values, errors: parsed.errors });

		const icon = form.get('icon');
		const file = icon instanceof File && icon.size > 0 ? icon : null;
		const iconError = file && iconProblem(file);
		if (iconError) return fail(400, { values, errors: { icon: iconError } });

		let icon_url: string | undefined;
		if (file) {
			try {
				icon_url = await uploadIcon(params.key, file);
			} catch (e) {
				return fail(500, { values, errors: { icon: (e as Error).message } });
			}
		}

		const { name, description, category, level, hidden, rule, threshold, sort_order } =
			parsed.value;
		const changes = { name, description, category, level, hidden, rule, threshold, sort_order };
		const { data, error: err } = await writer()
			.from('achievements')
			.update({
				...changes,
				...(icon_url ? { icon_url } : {}),
				edited_at: new Date().toISOString(),
				edited_by: await modName(locals)
			})
			.eq('key', params.key)
			.select('key');
		if (err) return fail(500, { values, errors: { name: `Saving failed: ${err.message}` } });
		if (!data.length) error(404, 'No such achievement');
		redirect(303, adminAchievementsHref({ done: 'saved', name: parsed.value.name }));
	},

	/** Deletes the achievement and every unlock of it. */
	delete: async ({ request, locals, params }) => {
		const form = await request.formData();
		if (form.get('confirm') !== params.key)
			return fail(400, { deleteError: `Type “${params.key}” to confirm.` });

		const db = writer();
		const { data: row } = await db
			.from('achievements')
			.select('name')
			.eq('key', params.key)
			.maybeSingle();
		const { data: deleted, error: err } = await db.rpc('admin_delete_achievement', {
			p_key: params.key,
			p_by: (await modName(locals)) ?? ''
		});
		if (err) return fail(500, { deleteError: `Deleting failed: ${err.message}` });
		if (!deleted) error(404, 'No such achievement');

		// Its icon isn't needed any more (failures here don't matter).
		await db.storage
			.from('achievements')
			.remove(Object.values(ICON_TYPES).map((ext) => `${params.key}.${ext}`))
			.catch(() => undefined);
		redirect(303, adminAchievementsHref({ done: 'deleted', name: row?.name ?? params.key }));
	}
};
