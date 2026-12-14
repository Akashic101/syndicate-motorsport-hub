import { redirect } from '@sveltejs/kit';
import { driverBestLaps, driverRaces, fetchAll, must } from '#lib/server/queries.ts';
import { supabase } from '#lib/server/supabase.ts';
import { careerSummary, meetings } from '#lib/career.ts';
import { compareHref } from '#lib/links.ts';
import type { PageServerLoad } from './$types';

const STEAM_ID = /^7656119\d{10}$/;

export const load: PageServerLoad = async ({ url, setHeaders }) => {
	// Everyone who has raced, for the two driver pickers.
	const drivers = await fetchAll((from, to) =>
		supabase
			.from('driver_stats')
			.select('guid, name, nation, first_seen, races')
			.gt('races', 0)
			.order('name')
			.order('guid')
			.range(from, to)
	);

	// The pickers send a GUID; without JavaScript they send the typed name instead.
	const pick = (value: string | null) => {
		const v = value?.trim();
		if (!v) return null;
		if (STEAM_ID.test(v)) return drivers.find((d) => d.guid === v) ?? null;
		const lower = v.toLowerCase();
		return drivers.find((d) => d.name?.toLowerCase() === lower) ?? null;
	};
	const rawA = url.searchParams.get('a');
	const rawB = url.searchParams.get('b');
	const a = pick(rawA);
	const b = pick(rawB);

	// Names typed into the form become GUID links, so the page can be shared.
	if ((a && a.guid !== rawA) || (b && b.guid !== rawB)) {
		redirect(303, compareHref(a?.guid ?? rawA, b?.guid ?? rawB));
	}

	setHeaders({ 'cache-control': 'public, max-age=120' });
	const pickers = drivers.map((d) => ({
		guid: d.guid,
		name: d.name ?? '',
		nation: d.nation,
		races: d.races
	}));
	if (!a || !b || a.guid === b.guid) {
		return { pickers, a, b, result: null };
	}

	const [statsA, statsB, racesA, racesB, lapsA, lapsB] = await Promise.all([
		supabase.from('driver_stats').select('*').eq('guid', a.guid).single(),
		supabase.from('driver_stats').select('*').eq('guid', b.guid).single(),
		driverRaces(a.guid),
		driverRaces(b.guid),
		driverBestLaps(a.guid),
		driverBestLaps(b.guid)
	]);

	const together = meetings(racesA, racesB);
	const sa = must(statsA);
	const sb = must(statsB);
	const ca = careerSummary(racesA);
	const cb = careerSummary(racesB);
	const pct = (clean: number | null, laps: number | null) =>
		laps ? Math.round(((clean ?? 0) / laps) * 100) : null;

	// [label, A, B, lower is better]
	const rows: {
		label: string;
		a: number | null;
		b: number | null;
		lowerIsBetter?: boolean;
		format?: string;
	}[] = [
		{ label: 'Races', a: ca.races, b: cb.races },
		{ label: 'Wins', a: ca.wins, b: cb.wins },
		{ label: 'Podiums', a: ca.podiums, b: cb.podiums },
		{ label: 'Poles', a: sa.poles, b: sb.poles },
		{
			label: 'Avg. finish',
			a: ca.avgFinish,
			b: cb.avgFinish,
			lowerIsBetter: true,
			format: 'position'
		},
		{ label: 'Places gained / race', a: ca.placesGained, b: cb.placesGained, format: 'signed' },
		{
			label: 'Clean laps',
			a: pct(sa.clean_laps, sa.laps),
			b: pct(sb.clean_laps, sb.laps),
			format: 'percent'
		},
		{ label: 'Personal bests', a: lapsA.length, b: lapsB.length },
		{
			label: 'Layouts raced',
			a: new Set(racesA.map((r) => `${r.track}|${r.config}`)).size,
			b: new Set(racesB.map((r) => `${r.track}|${r.config}`)).size
		},
		{
			label: 'Cars raced',
			a: new Set(racesA.map((r) => r.car)).size,
			b: new Set(racesB.map((r) => r.car)).size
		}
	];

	// Same track layout and car: both drivers' best clean laps, most recent first.
	const bBest = new Map(lapsB.map((l) => [`${l.track_name}|${l.track_config}|${l.car_model}`, l]));
	const sameCar = lapsA
		.flatMap((la) => {
			const lb = bBest.get(`${la.track_name}|${la.track_config}|${la.car_model}`);
			if (!lb || !la.lap_time_ms || !lb.lap_time_ms) return [];
			const latest = (la.date ?? '') > (lb.date ?? '') ? la.date : lb.date;
			return [
				{
					track: la.track_name ?? '',
					config: la.track_config ?? '',
					car: la.car_model ?? '',
					a: la.lap_time_ms,
					b: lb.lap_time_ms,
					latest
				}
			];
		})
		.sort((x, y) => (y.latest ?? '').localeCompare(x.latest ?? ''));

	return {
		pickers,
		a,
		b,
		result: {
			together: together.length,
			aheadA: together.filter((m) => m.ahead === 'a').length,
			aheadB: together.filter((m) => m.ahead === 'b').length,
			first: together.at(-1)?.a.date ?? null,
			last: together[0]?.a.date ?? null,
			rows,
			sameCar: sameCar.slice(0, 12),
			sameCarCount: sameCar.length,
			lastMeetings: together.slice(0, 6).map((m) => ({
				sessionId: m.a.sessionId,
				server: m.a.server,
				file: m.a.file,
				date: m.a.date,
				track: m.a.track,
				config: m.a.config,
				event: m.a.event,
				a: m.a.classified ? m.a.position : null,
				b: m.b.classified ? m.b.position : null
			}))
		}
	};
};
