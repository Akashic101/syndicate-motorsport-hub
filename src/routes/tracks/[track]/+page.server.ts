import { error, redirect } from '@sveltejs/kit';
import { modPageUrl } from '#lib/downloads.ts';
import { must, servers } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const track = params.track;
	const config = url.searchParams.get('config') ?? '';
	const serverSlug = url.searchParams.get('server') ?? '';

	const serverList = await servers();
	const server = serverList.find((s) => s.slug === serverSlug) ?? null;

	const [stats, cars, layouts, recent, content, contentLayouts, circuit] = await Promise.all([
		supabase
			.from('track_stats')
			.select('*')
			.eq('track_name', track)
			.eq('track_config', config)
			.maybeSingle(),
		supabase.rpc('track_cars', {
			p_track: track,
			p_config: config,
			...(server ? { p_server: server.id } : {})
		}),
		supabase
			.from('tracks')
			.select('track_config, layout, sessions')
			.eq('track_name', track)
			.order('sessions', { ascending: false }),
		supabase
			.from('sessions')
			.select(
				'id, file_name, type, variant, date, event_name, leader_name, leader_guid, driver_count, server:servers!inner(slug, name)'
			)
			.eq('track_name', track)
			.eq('track_config', config)
			.is('duplicate_of', null)
			.order('date', { ascending: false })
			.limit(20),
		supabase
			.from('content_tracks')
			.select(
				'name, track_title, country, city, description, tags, length_m, width, pitboxes, run, year, author, is_mod, download_url, preview_url, map_url, server_ids'
			)
			.eq('track_name', track)
			.eq('track_config', config)
			.maybeSingle(),
		supabase.from('content_tracks').select('track_config, name').eq('track_name', track),
		// The real circuit behind the folder (all layouts share it), if there is one.
		supabase
			.from('circuits')
			.select(
				'label, wikipedia_url, summary, opened, latitude, longitude, location, country, website, image_url, image_page_url, image_credit, image_license, racingcircuits_url'
			)
			.eq('track_name', track)
			.maybeSingle()
	]);
	const info = must(content);

	// Layouts that were driven, plus installed ones nobody has driven yet.
	const driven = must(layouts).map((l) => ({
		track_config: l.track_config ?? '',
		layout: l.layout,
		sessions: l.sessions ?? 0
	}));
	const allLayouts = [
		...driven,
		...must(contentLayouts)
			.filter((c) => !driven.some((d) => d.track_config === c.track_config))
			.map((c) => ({ track_config: c.track_config, layout: c.name, sessions: 0 }))
	];

	const trackStats =
		must(stats) ??
		// Installed but never driven: show the track with empty statistics.
		(info
			? {
					track_name: track,
					track_config: config,
					sessions: 0,
					races: 0,
					laps: 0,
					first_date: null,
					last_date: null,
					server_ids: info.server_ids
				}
			: null);
	if (!trackStats) {
		// No session without a layout: go to the most used layout instead.
		const first = allLayouts[0];
		if (first && first.track_config !== config) {
			redirect(
				307,
				`/tracks/${encodeURIComponent(track)}?config=${encodeURIComponent(first.track_config ?? '')}`
			);
		}
		error(404, 'Track not found');
	}

	const carList = must(cars);
	const carParam = url.searchParams.get('car');
	// Default to the most driven car: lap times across different cars aren't comparable.
	const car = carParam === 'all' ? null : (carParam ?? carList[0]?.car_model ?? null);

	const leaderboard = must(
		await supabase.rpc('track_leaderboard', {
			p_track: track,
			p_config: config,
			...(car ? { p_car: car } : {}),
			...(server ? { p_server: server.id } : {}),
			p_limit: 100
		})
	);

	const slugById = new Map(serverList.map((s) => [s.id, s.slug]));
	const sessionIds = [...new Set(leaderboard.map((l) => l.session_id))];
	const files = sessionIds.length
		? must(await supabase.from('sessions').select('id, file_name').in('id', sessionIds))
		: [];
	const fileById = new Map(files.map((f) => [f.id, f.file_name]));

	return {
		track,
		config,
		car,
		serverSlug: server?.slug ?? '',
		servers: serverList,
		stats: trackStats,
		layouts: allLayouts,
		content: info && { ...info, download_url: modPageUrl(info.download_url) },
		circuit: circuit.data?.label || circuit.data?.racingcircuits_url ? circuit.data : null,
		cars: carList,
		leaderboard: leaderboard.map((l) => ({
			...l,
			serverSlug: slugById.get(l.server_id) ?? null,
			fileName: fileById.get(l.session_id) ?? null
		})),
		recent: must(recent)
	};
};
