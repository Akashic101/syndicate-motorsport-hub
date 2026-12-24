import { httpUrl } from '#lib/safe-url.ts';
import { must } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ setHeaders }) => {
	const [series, upcoming, championships, servers] = await Promise.all([
		supabase
			.from('race_series')
			.select('id, slug, name, description, weekday, start_time, time_zone, server:servers(name)')
			.eq('active', true)
			.order('weekday')
			.order('sort_order'),
		supabase
			.from('upcoming_events')
			.select(
				'id, title, name, description, starts_at, url, series_slug, series_name, track_name, track_config'
			)
			.order('starts_at')
			.limit(20),
		supabase
			.from('championships')
			.select(
				'id, slug, name, season, description, status, start_date, end_date, round_count, sign_up_url, info_url, poster_url'
			)
			.order('start_date', { ascending: false, nullsFirst: true }),
		// Only the community's own servers (servers.listed), as on /servers.
		supabase
			.from('servers')
			.select('slug, name, base_url, remote_title')
			.eq('listed', true)
			.order('sort_order')
	]);

	// Sign-up and info links are entered by hand or copied from elsewhere: http(s) only.
	const all = (championships.data ?? []).map((c) => ({
		...c,
		sign_up_url: httpUrl(c.sign_up_url),
		info_url: httpUrl(c.info_url)
	}));
	setHeaders({ 'cache-control': 'public, max-age=120' });
	return {
		series: series.data ?? [],
		upcoming: (upcoming.data ?? []).map((e) => ({ ...e, url: httpUrl(e.url) })),
		current: all.filter((c) => c.status !== 'finished').reverse(),
		archive: all.filter((c) => c.status === 'finished'),
		servers: must(servers)
	};
};
