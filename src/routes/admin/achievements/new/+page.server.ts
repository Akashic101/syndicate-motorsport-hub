import { fail, redirect } from '@sveltejs/kit';
import { formValues, iconProblem, parseAchievementForm } from '#lib/admin-achievements.ts';
import { adminAchievementsHref } from '#lib/links.ts';
import { modName, reader, uploadIcon, writer } from '#lib/server/admin.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export const load: PageServerLoad = async () => {
	// New ones go to the end unless the mod picks another place.
	const { data } = await reader()
		.from('achievements')
		.select('sort_order')
		.order('sort_order', { ascending: false })
		.limit(1)
		.maybeSingle();
	return { nextSortOrder: (data?.sort_order ?? 0) + 1 };
};

export const actions: Actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const values = formValues(form);
		const parsed = parseAchievementForm(form);
		if (!parsed.ok) return fail(400, { values, errors: parsed.errors });

		const icon = form.get('icon');
		const file = icon instanceof File && icon.size > 0 ? icon : null;
		const iconError = file && iconProblem(file);
		if (iconError) return fail(400, { values, errors: { icon: iconError } });

		const db = writer();
		const by = await modName(locals);
		const { error: err } = await db
			.from('achievements')
			.insert({ ...parsed.value, edited_at: new Date().toISOString(), edited_by: by });
		if (err?.code === '23505')
			return fail(409, {
				values,
				errors: { key: `An achievement with the key “${parsed.value.key}” already exists.` }
			});
		if (err) return fail(500, { values, errors: { name: `Saving failed: ${err.message}` } });

		// A key used again after a delete: it's a new achievement now.
		await db.from('achievement_removals').delete().eq('key', parsed.value.key);

		if (file) {
			try {
				const url = await uploadIcon(parsed.value.key, file);
				await db.from('achievements').update({ icon_url: url }).eq('key', parsed.value.key);
			} catch (e) {
				// The achievement is saved; the mod can add the icon on the edit page.
				console.error(e);
			}
		}
		redirect(303, adminAchievementsHref({ done: 'created', name: parsed.value.name }));
	}
};
