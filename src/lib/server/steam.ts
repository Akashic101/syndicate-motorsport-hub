/**
 * Steam sign-in (OpenID 2.0), used once to link a Steam account to a Discord account.
 * Steam only tells us the SteamID64; nothing else is requested or stored.
 */

export const STEAM_OPENID = 'https://steamcommunity.com/openid/login';
const OPENID_NS = 'http://specs.openid.net/auth/2.0';
const IDENTIFIER_SELECT = 'http://specs.openid.net/auth/2.0/identifier_select';
const CLAIMED_ID = /^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/;
/** How old Steam's answer may be when it reaches us. */
const MAX_AGE_MS = 5 * 60 * 1000;
/** Cookie tying Steam's answer to the browser that started linking. */
export const STATE_COOKIE = 'steam_link_state';

/** Where to send the browser: Steam asks the user to sign in and comes back to returnTo. */
export function steamLoginUrl(returnTo: string, realm: string): string {
	const params = new URLSearchParams({
		'openid.ns': OPENID_NS,
		'openid.mode': 'checkid_setup',
		'openid.return_to': returnTo,
		'openid.realm': realm,
		'openid.identity': IDENTIFIER_SELECT,
		'openid.claimed_id': IDENTIFIER_SELECT
	});
	return `${STEAM_OPENID}?${params}`;
}

export type SteamCheck = { ok: true; steamGuid: string } | { ok: false; reason: string };

/**
 * Checks the answer Steam sent back, without asking Steam yet: it must be a positive answer
 * from Steam, for exactly this return URL, recent, and name a SteamID64.
 */
export function readSteamResponse(
	params: URLSearchParams,
	expectedReturnTo: string,
	now = Date.now()
): SteamCheck {
	if (params.get('openid.mode') === 'cancel') return { ok: false, reason: 'cancelled' };
	if (params.get('openid.ns') !== OPENID_NS || params.get('openid.mode') !== 'id_res')
		return { ok: false, reason: 'not a Steam sign-in answer' };
	if (params.get('openid.op_endpoint') !== STEAM_OPENID)
		return { ok: false, reason: 'not from Steam' };
	if (params.get('openid.return_to') !== expectedReturnTo)
		return { ok: false, reason: 'meant for another page' };

	const claimed = params.get('openid.claimed_id') ?? '';
	const match = CLAIMED_ID.exec(claimed);
	if (!match || params.get('openid.identity') !== claimed)
		return { ok: false, reason: 'no Steam ID in the answer' };

	const signed = (params.get('openid.signed') ?? '').split(',');
	for (const field of ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce'])
		if (!signed.includes(field)) return { ok: false, reason: `Steam did not sign ${field}` };

	// The nonce starts with the time Steam answered, e.g. 2026-12-10T21:00:00Z1a2b3c.
	const issued = Date.parse((params.get('openid.response_nonce') ?? '').slice(0, 20));
	if (!Number.isFinite(issued) || Math.abs(now - issued) > MAX_AGE_MS)
		return { ok: false, reason: 'answer expired' };

	return { ok: true, steamGuid: match[1] };
}

/** Asks Steam whether it really sent this answer (OpenID check_authentication). */
export async function confirmWithSteam(
	params: URLSearchParams,
	fetchFn: typeof fetch = fetch
): Promise<boolean> {
	const body = new URLSearchParams();
	for (const [key, value] of params) if (key.startsWith('openid.')) body.set(key, value);
	body.set('openid.mode', 'check_authentication');
	const res = await fetchFn(STEAM_OPENID, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body,
		signal: AbortSignal.timeout(10_000)
	});
	if (!res.ok) return false;
	return /^is_valid\s*:\s*true\s*$/m.test(await res.text());
}

/**
 * A same-site path to go back to after signing in; anything else becomes fallback.
 * Browsers drop tabs and newlines from URLs and treat "\\" like "/", so "/\t/evil.com" and
 * "/\\evil.com" would both leave the site: control characters, backslashes and anything that
 * doesn't stay on this origin are refused.
 */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
	if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return fallback;
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
	// Percent-encoded slashes and backslashes are what a later decode would turn into "//".
	if (/^\/(%2f|%5c)/i.test(next)) return fallback;
	const origin = 'https://same.invalid';
	let url: URL;
	try {
		url = new URL(next, origin);
	} catch {
		return fallback;
	}
	if (url.origin !== origin) return fallback;
	const path = url.pathname + url.search + url.hash;
	// Dot segments can collapse into "//" ("/.//evil.com" becomes "//evil.com").
	return path.startsWith('//') ? fallback : path;
}
