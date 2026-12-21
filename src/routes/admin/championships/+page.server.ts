import { error, fail } from '@sveltejs/kit';
import { adminClient } from '#lib/server/auth.ts';
import {
	removePoster,
	removeTrophy,
	uploadPoster,
	uploadTrophy,
	writer
} from '#lib/server/admin.ts';
import { supabase } from '#lib/server/supabase.ts';
import { posterProblem } from '#lib/posters.ts';
import { isGlb, TROPHY_POSITIONS, trophyProblem } from '#lib/trophies.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const { data, error: err } = await supabase
		.from('championships')
		.select('id, slug, name, status, start_date, end_date, poster_url')
		.order('start_date', { ascending: false, nullsFirst: true })
		.order('name');
	if (err) error(500, `Couldn't load championships: ${err.message}`);
	const trophies = await supabase
		.from('championship_trophies')
		.select('championship_id, position, model_url');
	if (trophies.error) error(500, `Couldn't load trophies: ${trophies.error.message}`);
	return { canWrite: !!adminClient(), championships: data, trophies: trophies.data };
};

function trophyPosition(form: FormData): number | null {
	const p = Number(form.get('position'));
	return (TROPHY_POSITIONS as readonly number[]).includes(p) ? p : null;
}

function championshipId(form: FormData): number | null {
	const id = Number(form.get('id'));
	return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export const actions: Actions = {
	/** Uploads (or replaces) a championship's poster. */
	upload: async ({ request }) => {
		const form = await request.formData();
		const id = championshipId(form);
		if (!id) return fail(400, { id, message: 'Pick a championship.' });
		const file = form.get('poster');
		if (!(file instanceof File) || file.size === 0)
			return fail(400, { id, message: 'Choose a picture first.' });
		const problem = posterProblem(file);
		if (problem) return fail(400, { id, message: problem });

		let poster_url: string;
		try {
			poster_url = await uploadPoster(id, file);
		} catch (e) {
			return fail(500, { id, message: e instanceof Error ? e.message : String(e) });
		}
		const { error: err } = await writer().from('championships').update({ poster_url }).eq('id', id);
		if (err) return fail(500, { id, message: `Saving failed: ${err.message}` });
		return { id, saved: true };
	},

	/** Takes a championship's poster away. */
	remove: async ({ request }) => {
		const id = championshipId(await request.formData());
		if (!id) return fail(400, { id, message: 'Pick a championship.' });
		const { error: err } = await writer()
			.from('championships')
			.update({ poster_url: null })
			.eq('id', id);
		if (err) return fail(500, { id, message: `Saving failed: ${err.message}` });
		await removePoster(id);
		return { id, removed: true };
	},

	/** Uploads (or replaces) the 3D trophy for P1, P2 or P3. */
	trophy: async ({ request }) => {
		const form = await request.formData();
		const id = championshipId(form);
		const position = trophyPosition(form);
		if (!id || !position)
			return fail(400, { id, position, message: 'Pick a championship and a place.' });
		const file = form.get('model');
		if (!(file instanceof File) || file.size === 0)
			return fail(400, { id, position, message: 'Choose a .glb file first.' });
		const problem = trophyProblem(file);
		if (problem) return fail(400, { id, position, message: problem });
		const bytes = await file.arrayBuffer();
		if (!isGlb(bytes))
			return fail(400, { id, position, message: "That file isn't a binary glTF (.glb) model." });

		let model_url: string;
		try {
			model_url = await uploadTrophy(id, position, bytes);
		} catch (e) {
			return fail(500, { id, position, message: e instanceof Error ? e.message : String(e) });
		}
		const { error: err } = await writer()
			.from('championship_trophies')
			.upsert(
				{ championship_id: id, position, model_url },
				{ onConflict: 'championship_id,position' }
			);
		if (err) return fail(500, { id, position, message: `Saving failed: ${err.message}` });
		return { id, position, trophySaved: true };
	},

	/** Takes a trophy away (drivers lose it from their profile). */
	trophyRemove: async ({ request }) => {
		const form = await request.formData();
		const id = championshipId(form);
		const position = trophyPosition(form);
		if (!id || !position)
			return fail(400, { id, position, message: 'Pick a championship and a place.' });
		const { error: err } = await writer()
			.from('championship_trophies')
			.delete()
			.eq('championship_id', id)
			.eq('position', position);
		if (err) return fail(500, { id, position, message: `Saving failed: ${err.message}` });
		await removeTrophy(id, position);
		return { id, position, trophyRemoved: true };
	}
};
