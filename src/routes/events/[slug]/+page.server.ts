import { httpUrl } from '#lib/safe-url.ts';
import { error } from '@sveltejs/kit';
import { fetchAll, must } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { PageServerLoad } from './$types';

/** A session of a round, as the sync stores it (championship_rounds.sessions). */
type RoundSession = {
	key: string;
	type: string;
	label: string;
	file: string | null;
	completed_at: string | null;
	scores: boolean;
};

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	const found = must(
		await supabase.from('championships').select('*').eq('slug', params.slug).maybeSingle()
	);
	if (!found) error(404, 'Championship not found');
	// Sign-up and info links are entered by hand or copied from elsewhere: http(s) only.
	const championship = {
		...found,
		sign_up_url: httpUrl(found.sign_up_url),
		info_url: httpUrl(found.info_url)
	};
	const id = championship.id;

	const [classes, rounds, standings, teams, podiums, trophies] = await Promise.all([
		supabase.from('championship_classes').select('*').eq('championship_id', id).order('sort_order'),
		supabase
			.from('championship_rounds')
			.select('*')
			.eq('championship_id', id)
			.order('round_number'),
		fetchAll((from, to) =>
			supabase
				.from('championship_standings')
				.select(
					'class_id, driver_guid, driver_name, team_name, standing, points, round_points, dropped_rounds, penalty, starts, wins, podiums, best_finish'
				)
				.eq('championship_id', id)
				.order('standing')
				.range(from, to)
		),
		supabase
			.from('championship_team_standings')
			.select('class_id, team_name, standing, points, penalty, drivers, wins, podiums')
			.eq('championship_id', id)
			.order('standing'),
		// The top three of every scoring session, with the session to link to.
		fetchAll((from, to) =>
			supabase
				.from('championship_results')
				.select(
					'round_number, session_key, class_id, driver_guid, driver_name, position, classified, fastest_lap, points, session:sessions(file_name, server:servers(slug))'
				)
				.eq('championship_id', id)
				.lte('position', 3)
				.order('round_number')
				.order('position')
				.range(from, to)
		),
		supabase
			.from('championship_trophies')
			.select('id, position, model_url')
			.eq('championship_id', id)
			.order('position')
	]);

	const classList = must(classes) ?? [];
	const roundRows = must(rounds) ?? [];

	// Per round: its scoring sessions, each with the podium per class and a link to the results.
	const roundsOut = roundRows.map((r) => {
		const sessions = ((r.sessions ?? []) as RoundSession[])
			.filter((s) => s.scores && s.type === 'RACE')
			.map((s) => {
				const rows = podiums.filter(
					(p) => p.round_number === r.round_number && p.session_key === s.key
				);
				const link = rows.find((p) => p.session)?.session;
				return {
					key: s.key,
					label: s.label,
					href:
						link?.server?.slug && link.file_name
							? { server: link.server.slug, file: link.file_name }
							: null,
					podium: classList.map((c) => ({
						class_id: c.class_id,
						drivers: rows
							.filter((p) => p.class_id === c.class_id && p.classified)
							.map((p) => ({
								guid: p.driver_guid,
								name: p.driver_name,
								position: p.position,
								points: Number(p.points)
							}))
					}))
				};
			});
		return {
			number: r.round_number,
			name: r.name,
			track: r.track_name,
			config: r.track_config,
			date: r.completed_at ?? r.scheduled_at,
			done: !!r.completed_at,
			multiplier: Number(r.points_multiplier),
			sessions
		};
	});

	setHeaders({ 'cache-control': 'public, max-age=120' });
	return {
		championship,
		classes: classList.map((c) => ({
			id: c.class_id,
			name: c.name,
			color: c.color,
			points: (c.points ?? []).map(Number),
			fastestLap: Number(c.points_fastest_lap),
			pole: Number(c.points_pole),
			secondRace: Number(c.second_race_multiplier),
			minRaceTime: Number(c.required_race_time_pct)
		})),
		rounds: roundsOut,
		trophies: (must(trophies) ?? []).map((t) => ({
			id: t.id,
			position: t.position,
			modelUrl: t.model_url
		})),
		standings: standings.map((s) => ({
			...s,
			points: Number(s.points),
			penalty: Number(s.penalty),
			round_points: (s.round_points ?? {}) as Record<string, number>
		})),
		teams: (must(teams) ?? []).map((t) => ({
			...t,
			points: Number(t.points),
			penalty: Number(t.penalty)
		}))
	};
};
