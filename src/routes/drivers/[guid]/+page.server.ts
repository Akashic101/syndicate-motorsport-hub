import type { XpSource } from '#lib/levels.ts';
import { cleanHardware, hardwareByGroup } from '#lib/hardware.ts';
import { error } from '@sveltejs/kit';
import { driverBestLaps, driverRaces, must } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import { achievementTiles, showcase } from '#lib/achievements.ts';
import { careerSummary, seasons, topCounts } from '#lib/career.ts';
import { profileLinks } from '#lib/socials.ts';
import { driverTrophies } from '#lib/server/trophies.ts';
import { trophyCase } from '#lib/trophies.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	const [stats, switches, details] = await Promise.all([
		supabase.from('driver_stats').select('*').eq('guid', params.guid).maybeSingle(),
		supabase
			.from('driver_settings')
			.select('display_name, nation, profile_public, wrapped_shared')
			.eq('steam_guid', params.guid)
			.maybeSingle(),
		// Bio, channels, hardware and pins: the database shows them for public profiles only.
		supabase
			.from('driver_profiles')
			.select(
				'pinned_achievements, pinned_trophies, bio, youtube, twitch, bluesky, show_steam, hardware'
			)
			.eq('steam_guid', params.guid)
			.maybeSingle()
	]);
	const settings = {
		data: switches.data ? { ...switches.data, ...(details.data ?? {}) } : null
	};
	const driver = must(stats);
	if (!driver) error(404, 'Driver not found');

	const name = settings.data?.display_name ?? driver.name ?? 'Unknown driver';
	const nation = settings.data?.nation ?? driver.nation;
	setHeaders({ 'cache-control': 'public, max-age=120' });

	// Public by default; a driver can hide their profile in the hub. Their results stay in the
	// race results, but there is no page that collects them.
	if (settings.data?.profile_public === false) {
		return { private: true as const, guid: params.guid, name };
	}

	const [
		races,
		bests,
		servers,
		standings,
		achievements,
		unlocks,
		shares,
		rating,
		level,
		xpEvents,
		trophies
	] = await Promise.all([
		driverRaces(params.guid),
		driverBestLaps(params.guid),
		supabase.from('servers').select('id, name'),
		supabase
			.from('championship_standings')
			.select('championship_id, team_name, standing, points, wins, starts')
			.eq('driver_guid', params.guid),
		supabase
			.from('achievements')
			.select('key, name, description, level, hidden, icon_url, sort_order'),
		supabase
			.from('driver_achievements')
			.select('achievement_key, unlocked_at')
			.eq('driver_guid', params.guid),
		supabase.from('achievement_stats').select('key, share'),
		// ELO and safety rating come from the old project (hourly copy); not every driver has one.
		supabase
			.from('driver_rating_stats')
			.select(
				'elo, start_elo, peak_elo, rank, percentile_rank, rated_drivers, license, safety_rating'
			)
			.eq('driver_guid', params.guid)
			.maybeSingle(),
		supabase.from('driver_levels').select('*').eq('driver_guid', params.guid).maybeSingle(),
		// The latest XP, with what each entry was for.
		supabase
			.from('driver_xp_events')
			.select(
				'source, ref, xp, earned_at, achievement_key, detail, session:sessions(track_name, track_config, type, file_name, server:servers(slug)), championship:championships(slug, name)'
			)
			.eq('driver_guid', params.guid)
			.order('earned_at', { ascending: false })
			.limit(10),
		driverTrophies(supabase, params.guid)
	]);

	// Place among all drivers with XP (1 = most XP).
	const levelRow = must(level);
	const ahead = levelRow
		? ((
				await supabase
					.from('driver_levels')
					.select('driver_guid', { count: 'exact', head: true })
					.gt('xp', levelRow.xp)
			).count ?? 0)
		: 0;

	const tiles = achievementTiles(
		must(achievements) ?? [],
		must(unlocks) ?? [],
		new Map(
			(must(shares) ?? []).flatMap((x) => (x.key && x.share != null ? [[x.key, x.share]] : []))
		)
	);

	// Championship names for the standings rows (empty until championships are imported).
	const standingRows = standings.data ?? [];
	const champs = standingRows.length
		? ((
				await supabase
					.from('championships')
					.select('id, slug, name, season, start_date, status')
					.in(
						'id',
						standingRows.map((s) => s.championship_id)
					)
			).data ?? [])
		: [];
	const championships = champs
		.map((c) => ({ ...c, ...standingRows.find((s) => s.championship_id === c.id)! }))
		.sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? ''));

	const serverNames = new Map((must(servers) ?? []).map((s) => [s.id, s.name]));
	return {
		private: false as const,
		guid: params.guid,
		name,
		nation,
		driver,
		serverNames: (driver.server_ids ?? []).map((id) => serverNames.get(id)).filter(Boolean),
		career: careerSummary(races),
		seasons: seasons(races),
		recent: races.slice(0, 100),
		bests: bests.slice(0, 100),
		bestCount: bests.length,
		favouriteTracks: topCounts(
			races.map((r) => `${r.track}|${r.config}`),
			5
		),
		favouriteCars: topCounts(
			races.map((r) => r.car).filter((c): c is string => !!c),
			5
		),
		layouts: new Set(races.map((r) => `${r.track}|${r.config}`)).size,
		cars: new Set(races.map((r) => r.car).filter(Boolean)).size,
		championships,
		rating: must(rating),
		achievements: tiles,
		showcase: showcase(tiles, settings.data?.pinned_achievements ?? []),
		trophies: trophyCase(trophies, settings.data?.pinned_trophies ?? []),
		wrappedShared: settings.data?.wrapped_shared ?? false,
		bio: settings.data?.bio ?? null,
		links: profileLinks(settings.data, params.guid),
		xp: levelRow
			? {
					total: levelRow.xp,
					place: ahead + 1,
					bySource: {
						race: levelRow.race_xp,
						practice: levelRow.practice_xp,
						championship: levelRow.championship_xp,
						achievement: levelRow.achievement_xp,
						community: levelRow.community_xp,
						game: levelRow.game_xp
					},
					recent: (must(xpEvents) ?? []).map((e) => ({
						source: e.source as XpSource,
						xp: e.xp,
						date: e.earned_at,
						detail: e.detail as Record<string, number | boolean>,
						session: e.session,
						championship: e.championship,
						achievement: e.achievement_key
							? (tiles.find((t) => t.key === e.achievement_key)?.name ?? e.achievement_key)
							: null
					}))
				}
			: null,
		hardware: hardwareByGroup(
			cleanHardware(settings.data?.hardware as Record<string, unknown> | null | undefined)
		)
	};
};
