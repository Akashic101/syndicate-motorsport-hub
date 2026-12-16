import { supabase } from '#lib/server/supabase.ts';
import { day, lapTime, number, prettyName, sessionLabel } from '#lib/format.ts';
import { levelTitle } from '#lib/levels.ts';
import type { Card } from './render.ts';

// What each link preview shows. Each returns null when the page doesn't exist (a 404 image).

const km = (m: number | null | undefined) => (m ? `${(m / 1000).toFixed(2)} km` : null);
const join = (...parts: (string | number | null | undefined | false)[]) =>
	parts.filter((p) => p !== null && p !== undefined && p !== false && p !== '').join(' · ');

export async function siteCard(): Promise<Card> {
	const { data } = await supabase
		.from('community_stats')
		.select('drivers, races, laps, nations')
		.maybeSingle();
	return {
		kind: 'Sim racing community',
		eyebrow: 'Assetto Corsa',
		title: 'Syndicate Motorsport',
		subtitle: 'Results, lap records, championships and live servers',
		stats: data
			? [
					{ label: 'Drivers', value: number(data.drivers) },
					{ label: 'Races', value: number(data.races) },
					{ label: 'Laps', value: number(data.laps) },
					{ label: 'Nations', value: number(data.nations) }
				]
			: []
	};
}

export async function driverCard(guid: string): Promise<Card | null> {
	const [stats, settings, level, rating] = await Promise.all([
		supabase
			.from('driver_stats')
			.select('name, nation, races, wins, podiums, poles')
			.eq('guid', guid)
			.maybeSingle(),
		supabase
			.from('driver_settings')
			.select('display_name, nation, profile_public')
			.eq('steam_guid', guid)
			.maybeSingle(),
		supabase.from('driver_levels').select('level').eq('driver_guid', guid).maybeSingle(),
		supabase
			.from('driver_rating_stats')
			.select('elo, license')
			.eq('driver_guid', guid)
			.maybeSingle()
	]);
	const d = stats.data;
	if (!d) return null;
	const name = settings.data?.display_name?.trim() || d.name;
	// A hidden profile shares nothing but the name.
	if (settings.data?.profile_public === false) {
		return { kind: 'Driver', title: name, subtitle: 'This driver keeps their profile private' };
	}
	const lvl = level.data?.level ?? null;
	const elo = rating.data?.elo ?? null;
	return {
		kind: 'Driver',
		eyebrow: lvl ? levelTitle(lvl) : null,
		badge: lvl ? { value: String(lvl), label: 'Level' } : null,
		title: name,
		nation: settings.data?.nation ?? d.nation,
		subtitle: rating.data ? `Licence ${rating.data.license} · Elo ${Math.round(elo ?? 0)}` : null,
		stats: [
			{ label: 'Races', value: number(d.races) },
			{ label: 'Wins', value: number(d.wins) },
			{ label: 'Podiums', value: number(d.podiums) },
			{ label: 'Poles', value: number(d.poles) }
		]
	};
}

export async function trackCard(track: string, config: string): Promise<Card | null> {
	const { data: layouts } = await supabase
		.from('track_catalog')
		.select(
			'track_config, name, track_title, layout, city, country, length_m, preview_url, races, laps'
		)
		.eq('track_name', track);
	const t =
		layouts?.find((l) => l.track_config === config) ??
		[...(layouts ?? [])].sort((a, b) => (b.races ?? 0) - (a.races ?? 0))[0];
	if (!t) return null;
	const { data: record } = await supabase
		.from('lap_record_holders')
		.select('lap_time_ms, driver_name')
		.eq('track_name', track)
		.eq('track_config', t.track_config)
		.order('lap_time_ms')
		.limit(1)
		.maybeSingle();
	return {
		kind: 'Circuit',
		eyebrow: t.layout ? `${t.layout} layout` : null,
		title: t.track_title || t.name || prettyName(track),
		subtitle: join(t.city, t.country, km(t.length_m)),
		stats: [
			{ label: 'Races', value: number(t.races) },
			{ label: 'Laps', value: number(t.laps) },
			...(record ? [{ label: 'Lap record', value: lapTime(record.lap_time_ms) }] : [])
		],
		image: t.preview_url ? { url: t.preview_url, shape: 'wide' } : null
	};
}

export async function carCard(model: string): Promise<Card | null> {
	const { data: c } = await supabase
		.from('car_catalog')
		.select('name, brand, year, class, bhp, weight_kg, drivers, laps, image_url')
		.eq('model', model)
		.maybeSingle();
	if (!c) return null;
	return {
		kind: 'Car',
		eyebrow: join(c.brand, c.year),
		title: c.name || prettyName(model),
		subtitle: join(c.class, c.bhp && `${c.bhp} bhp`, c.weight_kg && `${c.weight_kg} kg`),
		stats: [
			{ label: 'Drivers', value: number(c.drivers) },
			{ label: 'Laps', value: number(c.laps) }
		],
		image: c.image_url ? { url: c.image_url, shape: 'wide' } : null
	};
}

export async function sessionCard(server: string, file: string): Promise<Card | null> {
	const { data: s } = await supabase
		.from('sessions')
		.select(
			'id, type, variant, date, event_name, track_name, track_config, driver_count, lap_count, servers!inner(slug, name)'
		)
		.eq('servers.slug', server)
		.eq('file_name', file)
		.maybeSingle();
	if (!s) return null;
	const [track, results] = await Promise.all([
		supabase
			.from('track_catalog')
			.select('name')
			.eq('track_name', s.track_name)
			.eq('track_config', s.track_config)
			.maybeSingle(),
		supabase
			.from('results')
			.select('position, driver_name, best_lap_ms, car_model, disqualified')
			.eq('session_id', s.id)
			.gt('position', 0)
			.order('position')
			.limit(3)
	]);
	const models = [...new Set((results.data ?? []).map((r) => r.car_model).filter(Boolean))];
	const { data: cars } = models.length
		? await supabase
				.from('car_catalog')
				.select('model, name')
				.in('model', models as string[])
		: { data: [] };
	const carName = new Map((cars ?? []).map((c) => [c.model, c.name]));
	const race = s.type === 'RACE';
	return {
		kind: 'Results',
		eyebrow: join(sessionLabel(s.type, s.variant), day(s.date)),
		title: track.data?.name || prettyName(s.track_name),
		subtitle: join(s.event_name, s.servers.name),
		stats: [
			{ label: 'Drivers', value: number(s.driver_count) },
			{ label: 'Laps', value: number(s.lap_count) }
		],
		list: (results.data ?? [])
			.filter((r) => !r.disqualified)
			.map((r) => ({
				place: r.position,
				name: r.driver_name ?? 'Driver',
				detail: race
					? (carName.get(r.car_model ?? '') ?? prettyName(r.car_model))
					: `Best ${lapTime(r.best_lap_ms)}`
			}))
	};
}

export async function eventCard(slug: string): Promise<Card | null> {
	const { data: c } = await supabase
		.from('championships')
		.select('id, name, season, status, start_date, end_date, round_count, poster_url')
		.eq('slug', slug)
		.maybeSingle();
	if (!c) return null;
	const { data: standings } = await supabase
		.from('championship_standings')
		.select('standing, driver_name, points, class_id')
		.eq('championship_id', c.id)
		.order('standing')
		.limit(20);
	const firstClass = standings?.[0]?.class_id;
	const top = (standings ?? []).filter((r) => r.class_id === firstClass).slice(0, 5);
	const dates =
		c.start_date && c.end_date && c.start_date !== c.end_date
			? `${day(c.start_date)} – ${day(c.end_date)}`
			: c.start_date
				? day(c.start_date)
				: null;
	return {
		kind: 'Championship',
		eyebrow: join(`Season ${c.season}`, c.status && c.status[0].toUpperCase() + c.status.slice(1)),
		title: c.name,
		subtitle: join(dates, c.poster_url && top[0] && `Leader: ${top[0].driver_name}`),
		stats: c.round_count ? [{ label: 'Rounds', value: number(c.round_count) }] : [],
		image: c.poster_url ? { url: c.poster_url, shape: 'poster' } : null,
		list: c.poster_url
			? undefined
			: top.map((r) => ({ place: r.standing, name: r.driver_name, detail: `${r.points} pts` }))
	};
}
