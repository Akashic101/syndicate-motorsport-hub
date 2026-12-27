import { error, fail, redirect } from '@sveltejs/kit';
import { fetchAll, must } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import { parseRatingForm } from '#lib/race-ratings.ts';
import { raceForRating } from '#lib/server/race-ratings.ts';
import { httpUrl } from '#lib/safe-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const session = must(
		await supabase
			.from('sessions')
			.select(
				'id, file_name, type, variant, date, track_name, track_config, event_name, championship_id, format_version, duplicate_of, driver_count, lap_count, event_count, server:servers!inner(slug, name, base_url)'
			)
			.eq('server.slug', params.server)
			.eq('file_name', params.file)
			.maybeSingle()
	);
	if (!session) error(404, 'Session not found');

	if (session.duplicate_of !== null) {
		const original = must(
			await supabase
				.from('sessions')
				.select('file_name, server:servers!inner(slug)')
				.eq('id', session.duplicate_of)
				.maybeSingle()
		);
		if (original) redirect(301, `/sessions/${original.server.slug}/${original.file_name}`);
	}

	const id = session.id;
	const [results, cars, laps, events, penalties, copies, ratings, xp] = await Promise.all([
		supabase.from('results').select('*').eq('session_id', id).order('position'),
		supabase
			.from('session_cars')
			.select('car_id, model, skin, driver_guid, driver_team, driver_nation')
			.eq('session_id', id),
		fetchAll((from, to) =>
			supabase
				.from('laps')
				.select(
					'idx, lap_number, car_id, driver_guid, driver_name, car_model, lap_time_ms, sectors_ms, cuts, tyre, ambient_temp, road_temp, grip'
				)
				.eq('session_id', id)
				.order('idx')
				.range(from, to)
		),
		fetchAll((from, to) =>
			supabase
				.from('events')
				.select(
					'idx, type, driver_guid, driver_name, other_driver_guid, other_driver_name, impact_speed, after_session_end, replay_url, occurred_at'
				)
				.eq('session_id', id)
				.order('idx')
				.range(from, to)
		),
		supabase.from('penalties').select('*').eq('session_id', id).order('idx'),
		supabase.from('sessions').select('server:servers!inner(name)').eq('duplicate_of', id),
		// Drivers' ratings of the race (public details only; see race_ratings_public).
		session.type === 'RACE'
			? supabase
					.from('race_ratings_public')
					.select(
						'public, driver_guid, driver_name, car_model, car_fun, car_quality, track_fun, track_quality, clean_racing, comment, updated_at'
					)
					.eq('session_id', id)
					.order('updated_at', { ascending: false })
			: null,
		// XP each driver earned here (race result or pole position).
		supabase
			.from('driver_xp_events')
			.select('driver_guid, xp, detail')
			.eq('session_id', id)
			.eq('source', 'race')
	]);

	return {
		session,
		results: must(results),
		cars: must(cars),
		laps,
		// Replay links come from the game server's result file: http(s) only.
		events: events.map((e) => ({ ...e, replay_url: httpUrl(e.replay_url) })),
		penalties: must(penalties),
		alsoOn: must(copies).map((c) => c.server.name),
		ratings: ratings ? must(ratings) : null,
		xp: Object.fromEntries(
			(must(xp) ?? []).map((e) => [
				e.driver_guid,
				{ xp: e.xp, detail: e.detail as Record<string, number | boolean> }
			])
		),
		sourceUrl: `${session.server.base_url}/results/download/${encodeURIComponent(session.file_name)}.json`
	};
};

export const actions: Actions = {
	/** Saves the visitor's rating of this race (new or changed). */
	rate: async ({ request, params, locals }) => {
		const race = await raceForRating(locals, params.server, params.file);
		if (race.state !== 'can-rate') return fail(403, { message: race.message });
		const parsed = parseRatingForm(await request.formData(), race.cars);
		if (!parsed.ok) return fail(400, { errors: parsed.errors });

		// Insert or update: the policies only let a driver who raced write their own row.
		const { session_id, driver_guid, user_id } = race;
		const { error: err } = race.existing
			? await locals.supabase
					.from('race_ratings')
					.update(parsed.value)
					.eq('session_id', session_id)
					.eq('driver_guid', driver_guid)
			: await locals.supabase
					.from('race_ratings')
					.insert({ ...parsed.value, session_id, driver_guid, user_id });
		if (err) return fail(500, { message: `Saving your rating failed: ${err.message}` });
		return { saved: true };
	},

	/** Deletes the visitor's rating of this race. */
	unrate: async ({ params, locals }) => {
		const race = await raceForRating(locals, params.server, params.file);
		if (race.state !== 'can-rate') return fail(403, { message: race.message });
		const { error: err } = await locals.supabase
			.from('race_ratings')
			.delete()
			.eq('session_id', race.session_id)
			.eq('driver_guid', race.driver_guid);
		if (err) return fail(500, { message: `Deleting your rating failed: ${err.message}` });
		return { deleted: true };
	}
};
