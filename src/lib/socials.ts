/**
 * Driver channels on their public profile. What a driver types (a handle or a pasted URL)
 * is turned into a plain handle before it is saved, and links are only ever built here,
 * so a profile can't carry an arbitrary URL. Mirrors the checks on driver_settings.
 */

export const BIO_MAX = 500;

export type Social = 'youtube' | 'twitch' | 'bluesky';

export const SOCIALS: { key: Social; label: string; placeholder: string }[] = [
	{ key: 'youtube', label: 'YouTube', placeholder: '@yourchannel' },
	{ key: 'twitch', label: 'Twitch', placeholder: 'yourname' },
	{ key: 'bluesky', label: 'Bluesky', placeholder: 'yourname.bsky.social' }
];

/** The path of a pasted URL on one of `hosts`, or the input itself when it isn't a URL. */
function pathOn(input: string, hosts: string[]): string | null {
	const s = input.trim();
	const looksLikeUrl = /^https?:\/\//i.test(s) || hosts.some((h) => s.toLowerCase().startsWith(h));
	if (!looksLikeUrl) return s;
	let url: URL;
	try {
		url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
	return hosts.includes(host) ? url.pathname.replace(/^\/+|\/+$/g, '') : null;
}

const YOUTUBE = /^(@[A-Za-z0-9._-]{3,30}|UC[A-Za-z0-9_-]{22})$/;
const TWITCH = /^[a-z0-9_]{4,25}$/;
const BLUESKY = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * A handle as saved, `''` for an empty field (remove it), or `null` when it isn't valid.
 * Accepts `@name`, `name`, and profile URLs such as youtube.com/@name or
 * youtube.com/channel/UC…, twitch.tv/name, bsky.app/profile/name.bsky.social.
 */
export function parseSocial(kind: Social, input: string): string | null {
	if (!input.trim()) return '';
	if (kind === 'youtube') {
		const path = pathOn(input, ['youtube.com']);
		if (path === null) return null;
		const id = path.match(/^channel\/([^/]+)/)?.[1];
		const handle = id ?? (path.startsWith('@') || /^UC.{22}$/.test(path) ? path : `@${path}`);
		const first = handle.split('/')[0];
		return YOUTUBE.test(first) ? first : null;
	}
	if (kind === 'twitch') {
		const path = pathOn(input, ['twitch.tv']);
		if (path === null) return null;
		const name = path.replace(/^@/, '').split('/')[0].toLowerCase();
		return TWITCH.test(name) ? name : null;
	}
	const path = pathOn(input, ['bsky.app']);
	if (path === null) return null;
	const name = path
		.replace(/^profile\//, '')
		.replace(/^@/, '')
		.split('/')[0]
		.toLowerCase();
	return name.length <= 253 && BLUESKY.test(name) ? name : null;
}

/** The profile URL for a saved handle. */
export function socialUrl(kind: Social, handle: string): string {
	if (kind === 'youtube') {
		return handle.startsWith('@')
			? `https://www.youtube.com/${handle}`
			: `https://www.youtube.com/channel/${handle}`;
	}
	if (kind === 'twitch') return `https://www.twitch.tv/${handle}`;
	return `https://bsky.app/profile/${handle}`;
}

export function steamUrl(guid: string): string {
	return `https://steamcommunity.com/profiles/${guid}`;
}

export type ProfileLink = { label: string; handle: string; url: string };

/** The links a driver chose to show, in a fixed order. */
export function profileLinks(
	settings: {
		youtube?: string | null;
		twitch?: string | null;
		bluesky?: string | null;
		show_steam?: boolean | null;
	} | null,
	guid: string
): ProfileLink[] {
	if (!settings) return [];
	const links: ProfileLink[] = [];
	for (const s of SOCIALS) {
		const handle = settings[s.key];
		if (handle) links.push({ label: s.label, handle, url: socialUrl(s.key, handle) });
	}
	if (settings.show_steam)
		links.push({ label: 'Steam', handle: 'Steam profile', url: steamUrl(guid) });
	return links;
}
