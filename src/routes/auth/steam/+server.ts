import { redirect } from '@sveltejs/kit';
import { settingsHref } from '#lib/links.ts';
import { adminClient } from '#lib/server/auth.ts';
import { STATE_COOKIE, STEAM_OPENID, steamLoginUrl } from '#lib/server/steam.ts';
import type { RequestHandler } from './$types';

/** Sends a signed-in, not yet linked visitor to Steam to prove which Steam account is theirs. */
export const POST: RequestHandler = async ({ url, locals, cookies }) => {
	const session = await locals.session();
	if (!session) redirect(303, settingsHref());
	if (session.account?.steam_guid) redirect(303, settingsHref());
	if (!adminClient()) redirect(303, settingsHref({ error: 'steam-off' }));

	// Ties Steam's answer to this browser and this attempt.
	const state = crypto.randomUUID();
	cookies.set(STATE_COOKIE, state, {
		path: '/auth/steam',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 10 * 60
	});
	const returnTo = `${url.origin}/auth/steam/callback?state=${state}`;
	redirect(303, steamLoginUrl(returnTo, url.origin), { external: [new URL(STEAM_OPENID).origin] });
};
