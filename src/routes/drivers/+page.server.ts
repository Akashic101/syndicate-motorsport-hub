import { fetchAll } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import type { PageServerLoad } from './$types';

// The whole list (a few hundred drivers) is sent at once: search and the letter bar work in
// the browser without a round trip.
export const load: PageServerLoad = async ({ url, setHeaders }) => {
	const [stats, levels] = await Promise.all([
		fetchAll((from, to) =>
			supabase
				.from('driver_stats')
				.select('guid, name, nation, races, sessions, first_seen, last_seen')
				.order('name')
				.order('guid')
				.range(from, to)
		),
		fetchAll((from, to) =>
			supabase
				.from('driver_levels')
				.select('driver_guid, xp, level')
				.order('driver_guid')
				.range(from, to)
		)
	]);
	const byGuid = new Map(levels.map((l) => [l.driver_guid, l]));
	const drivers = stats.map((d) => {
		const l = d.guid ? byGuid.get(d.guid) : undefined;
		return { ...d, xp: l?.xp ?? 0, level: l?.level ?? 1 };
	});
	const newThisYear = drivers.filter(
		(d) => d.first_seen && new Date(d.first_seen).getUTCFullYear() === new Date().getUTCFullYear()
	).length;

	setHeaders({ 'cache-control': 'public, max-age=300' });
	return {
		drivers,
		nations: new Set(drivers.map((d) => d.nation).filter(Boolean)).size,
		newThisYear,
		q: url.searchParams.get('q') ?? '',
		letter: url.searchParams.get('letter') ?? '',
		all: url.searchParams.get('all') === '1',
		sort: url.searchParams.get('sort') === 'level' ? ('level' as const) : ('name' as const)
	};
};
