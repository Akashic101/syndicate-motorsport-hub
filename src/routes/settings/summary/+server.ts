import { json } from '@sveltejs/kit';
import type { Corner } from '#lib/corner.ts';
import { displayName } from '#lib/server/auth.ts';
import { httpUrl } from '#lib/safe-url.ts';
import type { RequestHandler } from './$types';

const RATE_WITHIN_MS = 14 * 24 * 3600 * 1000;

/**
 * "Your corner" on the home page: the visitor's latest race, championships, next race and
 * newest achievement. The home page is the same for everyone, so the browser asks here.
 */
export const GET: RequestHandler = async ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const session = await locals.session();
	if (!session) return json({ signedIn: false } satisfies Corner);
	const name = displayName(session.user, session.account);
	const guid = session.account?.steam_guid;
	if (!guid) return json({ signedIn: true, name, steamGuid: null } satisfies Corner);

	const db = locals.supabase;
	const [stats, rating, last, standings, achievement] = await Promise.all([
		db.from('driver_stats').select('races, wins, podiums').eq('guid', guid).maybeSingle(),
		db
			.from('driver_rating_stats')
			.select('elo, license, safety_rating')
			.eq('driver_guid', guid)
			.maybeSingle(),
		db
			.from('sessions')
			.select(
				'id, file_name, date, track_name, track_config, driver_count, server:servers!inner(slug), results!inner(position)'
			)
			.eq('results.driver_guid', guid)
			.eq('type', 'RACE')
			.is('duplicate_of', null)
			.order('date', { ascending: false })
			.limit(1)
			.maybeSingle(),
		db
			.from('championship_standings')
			.select(
				'standing, points, class_id, championship_id, championship:championships!inner(slug, name, status)'
			)
			.eq('driver_guid', guid)
			.in('championship.status', ['running', 'signup']),
		db
			.from('driver_achievements')
			.select('unlocked_at, achievement:achievements!inner(name, icon_url)')
			.eq('driver_guid', guid)
			.order('unlocked_at', { ascending: false })
			.limit(1)
			.maybeSingle()
	]);

	const champIds = [...new Set((standings.data ?? []).map((s) => s.championship_id))];
	const [rated, fields, round, upcoming] = await Promise.all([
		last.data
			? db
					.from('race_ratings')
					.select('session_id')
					.eq('session_id', last.data.id)
					.eq('driver_guid', guid)
					.maybeSingle()
			: null,
		// How many drivers are in each of the driver's classes, for "3rd of 14".
		champIds.length
			? db
					.from('championship_standings')
					.select('championship_id, class_id')
					.in('championship_id', champIds)
			: null,
		champIds.length
			? db
					.from('championship_rounds')
					.select('name, scheduled_at, track_name, championship:championships!inner(slug, name)')
					.in('championship_id', champIds)
					.is('completed_at', null)
					.gt('scheduled_at', new Date().toISOString())
					.order('scheduled_at')
					.limit(1)
					.maybeSingle()
			: null,
		db
			.from('upcoming_events')
			.select('title, series_name, starts_at, url')
			.order('starts_at')
			.limit(1)
	]);

	const classSize = new Map<string, number>();
	for (const f of fields?.data ?? []) {
		const k = `${f.championship_id}|${f.class_id}`;
		classSize.set(k, (classSize.get(k) ?? 0) + 1);
	}

	const l = last.data;
	const nextRound = round?.data;
	const nextEvent = upcoming.data?.[0];

	return json({
		signedIn: true,
		name,
		steamGuid: guid,
		stats: stats.data
			? {
					races: stats.data.races ?? 0,
					wins: stats.data.wins ?? 0,
					podiums: stats.data.podiums ?? 0
				}
			: null,
		rating: rating.data
			? {
					elo: rating.data.elo,
					license: rating.data.license,
					safety: rating.data.safety_rating
				}
			: null,
		lastRace: l
			? {
					server: l.server.slug,
					file: l.file_name,
					date: l.date,
					track: l.track_name,
					trackConfig: l.track_config,
					position: l.results[0]?.position ?? 0,
					field: l.driver_count,
					askToRate: !rated?.data && Date.now() - Date.parse(l.date) < RATE_WITHIN_MS
				}
			: null,
		championships: (standings.data ?? [])
			.map((s) => ({
				slug: s.championship.slug,
				name: s.championship.name,
				standing: s.standing,
				points: Number(s.points),
				drivers: classSize.get(`${s.championship_id}|${s.class_id}`) ?? 0
			}))
			.sort((a, b) => a.standing - b.standing),
		next: nextRound?.scheduled_at
			? {
					title: `${nextRound.championship.name}: ${nextRound.name}`,
					startsAt: nextRound.scheduled_at,
					url: null,
					championship: nextRound.championship.slug
				}
			: nextEvent
				? {
						title: nextEvent.series_name ?? nextEvent.title ?? 'Next race',
						startsAt: nextEvent.starts_at ?? '',
						url: httpUrl(nextEvent.url),
						championship: null
					}
				: null,
		achievement: achievement.data
			? {
					name: achievement.data.achievement.name,
					icon: achievement.data.achievement.icon_url,
					unlockedAt: achievement.data.unlocked_at
				}
			: null
	} satisfies Corner);
};
