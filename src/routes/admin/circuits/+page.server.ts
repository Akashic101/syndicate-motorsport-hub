import { error, fail } from '@sveltejs/kit';
import { adminClient } from '#lib/server/auth.ts';
import { modName, writer } from '#lib/server/admin.ts';
import { fetchAll } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import {
	circuitFacts,
	itemForArticle,
	parseCircuitRef,
	parseRacingCircuitsUrl
} from '#lib/wikidata.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export const load: PageServerLoad = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const [names, content, circuits] = await Promise.all([
		fetchAll((from, to) =>
			supabase
				.from('track_info')
				.select('track_name, name')
				.order('track_name')
				.order('track_config')
				.range(from, to)
		),
		fetchAll((from, to) =>
			supabase
				.from('content_tracks')
				.select('track_name, name, country, is_mod')
				.order('track_name')
				.order('track_config')
				.range(from, to)
		),
		supabase
			.from('circuits')
			.select(
				'track_name, wikidata_id, match_source, label, racingcircuits_url, opened, country, synced_at, updated_by'
			)
	]);
	if (circuits.error) error(500, `Couldn't load circuits: ${circuits.error.message}`);

	// One entry per track folder: its readable name and the country its config names.
	const folders = new Map<string, { name: string; country: string | null; mod: boolean }>();
	for (const c of content) {
		const f = folders.get(c.track_name);
		folders.set(c.track_name, {
			name: f?.name ?? c.name ?? c.track_name,
			country: f?.country ?? c.country,
			mod: (f?.mod ?? false) || !!c.is_mod
		});
	}
	for (const n of names) {
		const f = folders.get(n.track_name);
		folders.set(n.track_name, { name: n.name, country: f?.country ?? null, mod: f?.mod ?? true });
	}
	const byFolder = new Map(circuits.data.map((c) => [c.track_name, c]));

	return {
		canWrite: !!adminClient(),
		tracks: [...folders]
			.map(([track_name, f]) => ({ track_name, ...f, circuit: byFolder.get(track_name) ?? null }))
			.sort((a, b) => a.name.localeCompare(b.name) || a.track_name.localeCompare(b.track_name))
	};
};

function text(form: FormData, name: string): string {
	const v = form.get(name);
	return typeof v === 'string' ? v.trim() : '';
}

export const actions: Actions = {
	/** Sets the real circuit (or "none") and the racingcircuits.info page of one folder. */
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const track = text(form, 'track');
		if (!track) return fail(400, { track, message: 'Pick a track.' });
		const none = form.get('none') === 'on';
		const ref = text(form, 'circuit');
		const rcInput = text(form, 'racingcircuits');

		const racingcircuits_url = rcInput ? parseRacingCircuitsUrl(rcInput) : null;
		if (rcInput && !racingcircuits_url)
			return fail(400, {
				track,
				message:
					'The racingcircuits.info link should look like https://www.racingcircuits.info/europe/belgium/spa-francorchamps.html.'
			});

		const db = writer();
		const { data: current } = await db
			.from('circuits')
			.select('wikidata_id, match_source')
			.eq('track_name', track)
			.maybeSingle();

		let qid: string | null = null;
		if (!none && ref) {
			const parsed = parseCircuitRef(ref);
			if (!parsed)
				return fail(400, {
					track,
					message:
						'Paste a Wikidata id (Q172851), a wikidata.org link or an English Wikipedia link.'
				});
			try {
				qid = 'qid' in parsed ? parsed.qid : await itemForArticle(parsed.wikipedia);
			} catch {
				return fail(503, {
					track,
					message: "Wikidata didn't answer. Please try again in a minute."
				});
			}
			if (!qid)
				return fail(400, { track, message: 'That Wikipedia article has no Wikidata item.' });
		}

		const updated_by = (await modName(locals)) ?? null;
		const sameMatch = !none && qid === (current?.wikidata_id ?? null);
		let row: Record<string, unknown>;
		if (sameMatch) {
			// Only the racingcircuits.info page changed: an automatic match stays automatic.
			row = { racingcircuits_url, updated_by };
		} else if (qid) {
			let facts;
			try {
				facts = await circuitFacts(qid);
			} catch {
				return fail(503, {
					track,
					message: "Wikidata didn't answer. Please try again in a minute."
				});
			}
			if (!facts) return fail(400, { track, message: `Wikidata has no item ${qid}.` });
			row = {
				...facts,
				match_source: 'manual',
				racingcircuits_url,
				synced_at: new Date().toISOString(),
				updated_by
			};
		} else {
			// "No real circuit" (or the field was emptied): the sync leaves it alone from now on.
			row = {
				...Object.fromEntries(
					[
						'wikidata_id',
						'label',
						'wikipedia_url',
						'summary',
						'opened',
						'latitude',
						'longitude',
						'location',
						'country',
						'website',
						'image_url',
						'image_page_url',
						'image_credit',
						'image_license'
					].map((c) => [c, null])
				),
				match_source: 'manual',
				racingcircuits_url,
				synced_at: new Date().toISOString(),
				updated_by
			};
		}

		const { error: err } = await db.from('circuits').upsert({ track_name: track, ...row });
		if (err) return fail(500, { track, message: `Saving failed: ${err.message}` });
		return { track, saved: true };
	},

	/** Hands a folder back to the sync, which matches it again on its next run. */
	reset: async ({ request, locals }) => {
		const track = text(await request.formData(), 'track');
		if (!track) return fail(400, { track, message: 'Pick a track.' });
		const { error: err } = await writer()
			.from('circuits')
			.update({
				match_source: 'auto',
				wikidata_id: null,
				label: null,
				synced_at: null,
				updated_by: (await modName(locals)) ?? null
			})
			.eq('track_name', track);
		if (err) return fail(500, { track, message: `Saving failed: ${err.message}` });
		return { track, reset: true };
	}
};
