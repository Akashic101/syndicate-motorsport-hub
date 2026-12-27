import { httpUrl } from '#lib/safe-url.ts';
import { redirect } from '@sveltejs/kit';
import { fetchAll } from '#lib/server/queries.ts';
import { discordCounts, freshRecords, newcomers, recentUnlocks } from '#lib/server/home.ts';
import { puzzleTeaser } from '#lib/server/track-game.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { PageServerLoad } from './$types';

// The results list used to live at "/": keep old filtered links working.
const RESULT_PARAMS = ['server', 'type', 'track', 'q', 'page'];

export const load: PageServerLoad = async ({ url, setHeaders }) => {
	if (RESULT_PARAMS.some((p) => url.searchParams.has(p))) redirect(308, `/results${url.search}`);

	// Optional sections: a failed query (or a table that doesn't exist yet) hides the section
	// instead of breaking the home page.
	const [
		stats,
		upcoming,
		series,
		championships,
		races,
		records,
		unlocks,
		newFaces,
		discord,
		puzzle
	] = await Promise.all([
		supabase.from('community_stats').select('*').maybeSingle(),
		supabase
			.from('upcoming_events')
			.select('id, title, name, starts_at, url, series_name, series_slug, track_name, track_config')
			.order('starts_at')
			.limit(4),
		supabase
			.from('race_series')
			.select('slug, name, description, weekday, start_time, time_zone')
			.eq('active', true)
			.order('sort_order'),
		supabase
			.from('championships')
			.select('slug, name, season, description, status, start_date, round_count')
			.in('status', ['signup', 'running'])
			.order('start_date'),
		supabase
			.from('sessions')
			.select(
				'id, file_name, date, track_name, track_config, event_name, driver_count, leader_name, leader_guid, server:servers!inner(slug)'
			)
			.eq('type', 'RACE')
			.is('duplicate_of', null)
			.gt('driver_count', 1)
			.order('date', { ascending: false })
			.limit(6),
		freshRecords(),
		recentUnlocks(),
		newcomers(),
		discordCounts(),
		puzzleTeaser()
	]);

	// Until community_stats exists (migration 20261210200000), count drivers directly.
	let community = stats.data;
	if (!community) {
		const drivers = await fetchAll((from, to) =>
			supabase.from('drivers').select('nation').order('guid').range(from, to)
		);
		const nations = new Set(drivers.map((d) => d.nation).filter(Boolean)).size;
		community = { drivers: drivers.length, nations } as NonNullable<typeof stats.data>;
	}

	setHeaders({ 'cache-control': 'public, max-age=120' });
	return {
		stats: community,
		upcoming: (upcoming.data ?? []).map((e) => ({ ...e, url: httpUrl(e.url) })),
		series: series.data ?? [],
		championships: championships.data ?? [],
		races: races.data ?? [],
		records,
		unlocks,
		newFaces,
		discord,
		puzzle
	};
};
