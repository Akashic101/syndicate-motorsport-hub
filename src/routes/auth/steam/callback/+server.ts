import { redirect } from '@sveltejs/kit';
import { settingsHref } from '#lib/links.ts';
import { adminClient } from '#lib/server/auth.ts';
import { confirmWithSteam, readSteamResponse, STATE_COOKIE } from '#lib/server/steam.ts';
import type { RequestHandler } from './$types';

/** Steam sends the visitor back here. The link is saved only after Steam confirms its answer. */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	const state = cookies.get(STATE_COOKIE);
	cookies.delete(STATE_COOKIE, { path: '/auth/steam' });

	const session = await locals.session();
	if (!session) redirect(303, settingsHref({ error: 'signed-out' }));
	if (session.account?.steam_guid) redirect(303, settingsHref());
	if (!session.account) redirect(303, settingsHref({ error: 'no-account' }));

	if (!state || url.searchParams.get('state') !== state)
		redirect(303, settingsHref({ error: 'steam-expired' }));
	const check = readSteamResponse(url.searchParams, `${url.origin}${url.pathname}?state=${state}`);
	if (!check.ok)
		redirect(
			303,
			settingsHref({ error: check.reason === 'cancelled' ? 'steam-cancelled' : 'steam' })
		);

	let confirmed = false;
	try {
		confirmed = await confirmWithSteam(url.searchParams);
	} catch {
		redirect(303, settingsHref({ error: 'steam-down' }));
	}
	if (!confirmed) redirect(303, settingsHref({ error: 'steam' }));

	const admin = adminClient();
	if (!admin) redirect(303, settingsHref({ error: 'steam-off' }));
	const { error } = await admin
		.from('accounts')
		.update({
			steam_guid: check.steamGuid,
			steam_linked_at: new Date().toISOString(),
			steam_link_source: 'steam_openid'
		})
		.eq('user_id', session.user.id)
		.is('steam_guid', null);
	// 23505: this Steam account is already linked to another Discord account.
	if (error)
		redirect(303, settingsHref({ error: error.code === '23505' ? 'steam-taken' : 'steam-save' }));

	redirect(303, settingsHref({ linked: 1 }));
};
