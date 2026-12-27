/**
 * Links that come from data (scraped servers, Discord, the old project, admin forms) end up
 * in href and src attributes, and Svelte does not filter `javascript:` or `data:` there.
 * Only absolute http(s) links pass; everything else becomes null.
 */
export function httpUrl(value: string | null | undefined): string | null {
	if (typeof value !== 'string') return null;
	const s = value.trim();
	// Browsers drop tabs and newlines inside URLs, so "java\tscript:" would still run.
	// eslint-disable-next-line no-control-regex
	if (!s || /[\u0000-\u001f\u007f]/.test(s)) return null;
	let parsed: URL;
	try {
		parsed = new URL(s);
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
	if (!parsed.hostname) return null;
	return parsed.href;
}

/**
 * Like httpUrl, for a link that may be relative to `base` (a server's own pages).
 * The result is still absolute and http(s) only.
 */
export function httpUrlFrom(value: string | null | undefined, base: string): string | null {
	if (typeof value !== 'string') return null;
	const s = value.trim();
	// eslint-disable-next-line no-control-regex
	if (!s || /[\u0000-\u001f\u007f]/.test(s)) return null;
	try {
		return httpUrl(new URL(s, base.endsWith('/') ? base : `${base}/`).href);
	} catch {
		return null;
	}
}
