import { error, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { isAdminRequest } from '#lib/mods.ts';
import { accountFor, currentUser, userClient } from '#lib/server/auth.ts';
import { DiscordUnavailable, isMod } from '#lib/server/mods.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const supabase = userClient(event.cookies);
	event.locals.supabase = supabase;
	// Set below only after the mod check passed; admin writes refuse to run without it.
	event.locals.mod = false;

	// Only routes that ask pay for the check with Supabase Auth; public pages never do.
	let session: Promise<App.Session | null> | undefined;
	event.locals.session = () =>
		(session ??= currentUser(supabase, event.cookies).then(async (user) =>
			user ? { user, account: await accountFor(supabase, user.id) } : null
		));

	// Admin pages and their forms: only members with the Mod role on Discord. Checked here,
	// before any load or action runs, so no admin route can forget it. Decided by the route
	// the router matched, not the raw URL: `/%61dmin` is routed to /admin too.
	const admin = isAdminRequest(event.url.pathname, event.route.id);
	if (admin) {
		const current = await event.locals.session();
		if (!current) {
			const next = event.url.pathname + event.url.search;
			redirect(303, `/settings?next=${encodeURIComponent(next)}`);
		}
		let mod: boolean;
		try {
			mod = await isMod(current);
		} catch (e) {
			if (!(e instanceof DiscordUnavailable)) throw e;
			console.error('Admin check:', e.message);
			error(503, "Couldn't check your Discord roles. Please try again in a minute.");
		}
		if (!mod) error(404, 'Not found');
		event.locals.mod = true;
	}

	const response = await resolve(event, {
		filterSerializedResponseHeaders: (name) =>
			name === 'content-range' || name === 'x-supabase-api-version'
	});

	// Pages are cached as the same page for everyone. A response that sets or clears a
	// session cookie belongs to one visitor, so it must never be cached.
	if (admin || response.headers.getSetCookie().some((c) => c.startsWith('sb-'))) {
		response.headers.set('cache-control', 'private, no-store');
	}
	return response;
};
