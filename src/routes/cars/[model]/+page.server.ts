import { error } from '@sveltejs/kit';
import { modPageUrl } from '#lib/downloads.ts';
import { must, servers } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const model = params.model;
	const [car, records, recent, serverList] = await Promise.all([
		supabase.from('car_catalog').select('*').eq('model', model).maybeSingle(),
		supabase
			.from('lap_records')
			.select('track_name, track_config, driver_guid, driver_name, lap_time_ms, date, server_id')
			.eq('car_model', model)
			.order('lap_time_ms')
			.limit(5000),
		supabase
			.from('sessions')
			.select(
				'id, file_name, type, variant, date, track_name, track_config, event_name, driver_count, server:servers!inner(slug, name), session_cars!inner(model)'
			)
			.eq('session_cars.model', model)
			.is('duplicate_of', null)
			.order('date', { ascending: false })
			.limit(15),
		servers()
	]);

	const row = must(car);
	// Materialized view columns are typed as nullable; these never are.
	const laps = must(records).map((l) => ({
		...l,
		track_name: l.track_name ?? '',
		track_config: l.track_config ?? '',
		driver_guid: l.driver_guid ?? '',
		driver_name: l.driver_name ?? '',
		lap_time_ms: l.lap_time_ms ?? 0
	}));
	// Driven on our servers but no longer installed anywhere: still show what we know.
	if (!row && laps.length === 0) error(404, 'Car not found');

	// Fastest lap per track layout, with how many drivers set a time there.
	const byTrack = new Map<string, { best: (typeof laps)[number]; drivers: Set<string> }>();
	for (const l of laps) {
		const k = `${l.track_name}|${l.track_config}`;
		const t = byTrack.get(k);
		if (t) t.drivers.add(l.driver_guid);
		else byTrack.set(k, { best: l, drivers: new Set([l.driver_guid]) });
	}
	const trackRecords = [...byTrack.values()]
		.map(({ best, drivers }) => ({ ...best, drivers: drivers.size }))
		.sort((a, b) => b.drivers - a.drivers || a.track_name.localeCompare(b.track_name));

	return {
		model,
		car: row && { ...row, download_url: modPageUrl(row.download_url) },
		trackRecords,
		recent: must(recent).map((s) => ({
			id: s.id,
			file_name: s.file_name,
			type: s.type,
			variant: s.variant,
			date: s.date,
			track_name: s.track_name,
			track_config: s.track_config,
			event_name: s.event_name,
			server: s.server
		})),
		servers: serverList
			.filter((s) => row?.server_ids?.includes(s.id))
			.map((s) => ({ slug: s.slug, name: s.name }))
	};
};
