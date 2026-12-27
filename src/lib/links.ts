import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';

type Params = Record<string, string | number | null | undefined>;

/** `?a=1&b=2` without empty values, or '' when nothing is left. */
export function query(params: Params): string {
	const entries = Object.entries(params)
		.filter(([, v]) => v !== null && v !== undefined && v !== '')
		.map(([k, v]) => [k, String(v)]);
	return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
}

/** The results (sessions) list. */
export function resultsHref(params: Params = {}): ResolvedPathname {
	return resolve(`/results${query(params)}` as `/results?${string}`);
}

export function sessionHref(server: string, file: string): ResolvedPathname {
	return resolve('/sessions/[server]/[file]', { server, file });
}

export function driversHref(params: Params = {}): ResolvedPathname {
	return resolve(`/drivers${query(params)}` as `/drivers?${string}`);
}

export function driverHref(guid: string): ResolvedPathname {
	return resolve('/drivers/[guid]', { guid });
}

export function tracksHref(params: Params = {}): ResolvedPathname {
	return resolve(`/tracks${query(params)}` as `/tracks?${string}`);
}

export function trackHref(track: string, params: Params = {}): ResolvedPathname {
	return resolve(`/tracks/[track]${query(params)}` as `/tracks/[track]?${string}`, { track });
}

export function serversHref(): ResolvedPathname {
	return resolve('/servers');
}

export function carsHref(params: Params = {}): ResolvedPathname {
	return resolve(`/cars${query(params)}` as `/cars?${string}`);
}

/** `model` is the car's folder name, e.g. ks_porsche_911_gt3_r_2016. */
export function carHref(model: string): ResolvedPathname {
	return resolve('/cars/[model]', { model });
}

export function eventsHref(): ResolvedPathname {
	return resolve('/events');
}

export function championshipHref(slug: string): ResolvedPathname {
	return resolve('/events/[slug]', { slug });
}

export function supportHref(): ResolvedPathname {
	return resolve('/support');
}

/** Head-to-head page; `a` and `b` are Steam GUIDs. */
export function compareHref(a?: string | null, b?: string | null): ResolvedPathname {
	return resolve(`/compare${query({ a, b })}` as `/compare?${string}`);
}

/** The daily guessing game. */
export function trackOfTheDayHref(): ResolvedPathname {
	return resolve('/track-of-the-day');
}

/** The outline of the track in a round of the daily game. */
export function trackGameMapHref(round: string): ResolvedPathname {
	return resolve('/track-of-the-day/map/[round]', { round });
}

/** Sign-in, Discord, the Steam link and the driver's public profile. */
export function settingsHref(params: Params = {}): ResolvedPathname {
	return resolve(`/settings${query(params)}` as `/settings?${string}`);
}

/** The visitor's own Wrapped (sign-in decides whose). */
export function wrappedHref(): ResolvedPathname {
	return resolve('/wrapped');
}

/** A driver's Wrapped, public only when they share it. */
export function driverWrappedHref(guid: string): ResolvedPathname {
	return resolve('/drivers/[guid]/wrapped', { guid });
}

/** One card of a shared Wrapped, served by the site; `v` busts caches after a regeneration. */
export function driverWrappedFileHref(guid: string, file: string, v?: string): ResolvedPathname {
	return resolve(
		`/drivers/[guid]/wrapped/[file]${query({ v })}` as `/drivers/[guid]/wrapped/[file]?${string}`,
		{ guid, file }
	);
}

/** Admin pages: only members with the Mod role on Discord. */
export function adminHref(): ResolvedPathname {
	return resolve('/admin');
}

/** Which real circuit each track is based on. */
export function adminCircuitsHref(): ResolvedPathname {
	return resolve('/admin/circuits');
}

export function adminChampionshipsHref(): ResolvedPathname {
	return resolve('/admin/championships');
}

export function adminTrackGameHref(): ResolvedPathname {
	return resolve('/admin/track-of-the-day');
}

export function adminWrappedHref(): ResolvedPathname {
	return resolve('/admin/wrapped');
}

export function adminAchievementsHref(params: Params = {}): ResolvedPathname {
	return resolve(`/admin/achievements${query(params)}` as `/admin/achievements?${string}`);
}

export function adminAchievementNewHref(): ResolvedPathname {
	return resolve('/admin/achievements/new');
}

export function adminAchievementEditHref(key: string): ResolvedPathname {
	return resolve('/admin/achievements/edit/[key]', { key });
}

/** Automatic achievements drivers have reached but don't have yet, to approve. */
export function adminAchievementCheckHref(): ResolvedPathname {
	return resolve('/admin/achievements/check');
}

/** Award achievements to a driver by hand, or take them away. */
export function adminAwardHref(params: Params = {}): ResolvedPathname {
	return resolve(
		`/admin/achievements/award${query(params)}` as `/admin/achievements/award?${string}`
	);
}

/** The visitor's own rating of a race (asked by the browser; never cached). */
export function myRatingHref(server: string, file: string): ResolvedPathname {
	return resolve('/sessions/[server]/[file]/my-rating', { server, file });
}
