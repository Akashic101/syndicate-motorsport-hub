import { resolve } from '$app/paths';

// Paths of the link preview images (src/routes/og). The version changes when what the card
// shows changes, so Discord, which keeps a preview for a long time, fetches the new one.

const v = (...parts: (string | number | null | undefined)[]) => parts.map((p) => p ?? '').join('-');

const withVersion = (path: string, version: string, params: Record<string, string> = {}) => {
	const q = new URLSearchParams({ ...params, v: version });
	return `${path}?${q}`;
};

export function driverOg(guid: string, ...version: (string | number | null | undefined)[]) {
	return withVersion(resolve('/og/drivers/[guid]', { guid }), v(...version));
}

export function trackOg(
	track: string,
	config: string,
	...version: (string | number | null | undefined)[]
) {
	return withVersion(
		resolve('/og/tracks/[track]', { track }),
		v(...version),
		config ? { config } : {}
	);
}

export function carOg(model: string, ...version: (string | number | null | undefined)[]) {
	return withVersion(resolve('/og/cars/[model]', { model }), v(...version));
}

export function sessionOg(server: string, file: string) {
	return resolve('/og/sessions/[server]/[file]', { server, file });
}

export function eventOg(slug: string, ...version: (string | number | null | undefined)[]) {
	return withVersion(resolve('/og/events/[slug]', { slug }), v(...version));
}
