/** Who may open the admin pages: members with the "Mod" role on our Discord server. */

interface DiscordUser {
	user_metadata: Record<string, unknown>;
	identities?: { provider: string; id: string }[] | null;
}

const SNOWFLAKE = /^\d{5,25}$/;

/**
 * The user's Discord id: from their account, else from their Discord identity.
 * Never from user_metadata: every signed-in user can write their own metadata
 * (supabase.auth.updateUser), so it would let anyone claim a mod's Discord id.
 */
export function modDiscordId(
	user: DiscordUser,
	account: { discord_id: string } | null
): string | null {
	const candidates = [
		account?.discord_id,
		user.identities?.find((i) => i.provider === 'discord')?.id
	];
	for (const id of candidates) if (typeof id === 'string' && SNOWFLAKE.test(id)) return id;
	return null;
}

export function hasRole(roles: readonly string[], allowed: readonly string[]): boolean {
	return roles.some((r) => allowed.includes(r));
}

/**
 * The path as the router sees it, for deciding whether a request is an admin one.
 * The router matches the decoded path, so `/%61dmin` is `/admin`: decode until nothing
 * changes (or the next round wouldn't decode), then fold case, backslashes and repeated
 * slashes. Over-matching is harmless (such paths only 404); under-matching would skip the
 * mod check.
 */
export function normalisePath(pathname: string): string {
	let path = pathname;
	for (let i = 0; i < 10; i++) {
		let next: string;
		try {
			next = decodeURIComponent(path);
		} catch {
			break; // e.g. a literal "%" left after decoding "%25": keep what decoded so far
		}
		if (next === path) break;
		path = next;
	}
	return path
		.replace(/\\/g, '/')
		.replace(/\/{2,}/g, '/')
		.toLowerCase();
}

/** Paths under /admin (and /admin itself), which only mods may open. */
export function isAdminPath(pathname: string): boolean {
	const path = normalisePath(pathname);
	return path === '/admin' || path.startsWith('/admin/');
}

/** Route ids of the admin pages ('/admin', '/admin/achievements/edit/[key]', …). */
export function isAdminRoute(routeId: string | null | undefined): boolean {
	if (!routeId) return false;
	// Route groups such as (app) don't show in URLs; drop them before comparing.
	const id = routeId.replace(/\/\([^/]*\)/g, '') || '/';
	return id === '/admin' || id.startsWith('/admin/');
}

/**
 * Whether this request must pass the mod check: by the route the router matched (what will
 * actually run), and by the path as a second opinion.
 */
export function isAdminRequest(pathname: string, routeId: string | null | undefined): boolean {
	return isAdminRoute(routeId) || isAdminPath(pathname);
}
