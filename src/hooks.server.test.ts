import { beforeEach, describe, expect, it, vi } from 'vitest';

// The hook's collaborators: Supabase Auth and the Discord role lookup.
const auth = vi.hoisted(() => ({
	userClient: vi.fn(() => ({ marker: 'client' })),
	currentUser: vi.fn(),
	accountFor: vi.fn()
}));
const mods = vi.hoisted(() => {
	class DiscordUnavailable extends Error {}
	return { DiscordUnavailable, isMod: vi.fn() };
});
vi.mock('#lib/server/auth.ts', () => auth);
vi.mock('#lib/server/mods.ts', () => mods);

const { handle } = await import('./hooks.server.ts');

const MOD_USER = { id: 'u1' };
const ACCOUNT = { user_id: 'u1', discord_id: '111111111111111111' };

/** A request as SvelteKit hands it to handle: url as sent, route as the router matched it. */
function makeEvent(path: string, routeId: string | null) {
	const url = new URL(`https://site.test${path}`);
	return {
		url,
		route: { id: routeId },
		cookies: { getAll: () => [], get: () => undefined, set: vi.fn(), delete: vi.fn() },
		locals: {} as App.Locals
	};
}

function okResolve(headers: Record<string, string> = {}) {
	return vi.fn(() => Promise.resolve(new Response('ok', { headers })));
}

/** Runs handle and returns either the response or what it threw (redirect / error). */
async function run(path: string, routeId: string | null, resolve = okResolve()) {
	const event = makeEvent(path, routeId);
	try {
		const response = await handle({ event, resolve } as never);
		return { event, resolve, response, thrown: null as unknown };
	} catch (thrown) {
		return {
			event,
			resolve,
			response: null,
			thrown: thrown as { status: number; location?: string }
		};
	}
}

beforeEach(() => {
	vi.clearAllMocks();
	auth.currentUser.mockResolvedValue(null);
	auth.accountFor.mockResolvedValue(null);
	mods.isMod.mockResolvedValue(false);
});

describe('handle: public pages', () => {
	it('lets them through without asking Supabase Auth or Discord', async () => {
		const r = await run('/drivers/76561198000000001', '/drivers/[guid]');
		expect(r.thrown).toBeNull();
		expect(r.resolve).toHaveBeenCalledOnce();
		expect(auth.currentUser).not.toHaveBeenCalled();
		expect(mods.isMod).not.toHaveBeenCalled();
		expect(r.event.locals.mod).toBe(false);
	});

	it('gives every request a Supabase client and a lazy session', async () => {
		const r = await run('/', '/');
		expect(r.event.locals.supabase).toEqual({ marker: 'client' });
		expect(typeof r.event.locals.session).toBe('function');
	});

	it('asks Supabase Auth only once per request, however often the session is read', async () => {
		auth.currentUser.mockResolvedValue(MOD_USER);
		auth.accountFor.mockResolvedValue(ACCOUNT);
		const r = await run('/settings', '/settings');
		const [a, b] = await Promise.all([r.event.locals.session(), r.event.locals.session()]);
		await r.event.locals.session();
		expect(a).toEqual({ user: MOD_USER, account: ACCOUNT });
		expect(b).toBe(a);
		expect(auth.currentUser).toHaveBeenCalledOnce();
		expect(auth.accountFor).toHaveBeenCalledOnce();
	});

	it('marks responses that set session cookies as uncacheable', async () => {
		const resolve = vi.fn(() => {
			const res = new Response('ok');
			res.headers.append('set-cookie', 'sb-abc-auth-token=x; Path=/');
			return Promise.resolve(res);
		});
		const r = await run('/', '/', resolve);
		expect(r.response?.headers.get('cache-control')).toBe('private, no-store');
	});

	it('leaves other responses cacheable', async () => {
		const resolve = okResolve({ 'cache-control': 'public, max-age=60' });
		const r = await run('/', '/', resolve);
		expect(r.response?.headers.get('cache-control')).toBe('public, max-age=60');
	});
});

// Every way to reach the admin pages, including the encodings that skipped the check before.
const ADMIN_REQUESTS: [string, string | null][] = [
	['/admin', '/admin'],
	['/admin/achievements', '/admin/achievements'],
	['/admin/achievements/__data.json', '/admin/achievements'],
	['/admin/achievements/edit/first_win', '/admin/achievements/edit/[key]'],
	['/admin/championships?/poster', '/admin/championships'],
	['/%61dmin/achievements', '/admin/achievements'],
	['/%61dmin/achievements/__data.json', '/admin/achievements'],
	['/a%64min/wrapped', '/admin/wrapped'],
	['/%61%64%6D%69%6E/circuits', '/admin/circuits'],
	['/%2561dmin/circuits', null],
	['/ADMIN', null],
	['//admin/wrapped', null]
];

describe('handle: admin pages', () => {
	it.each(ADMIN_REQUESTS)('sends signed-out visitors of %j to sign in', async (path, route) => {
		const r = await run(path, route);
		expect(r.thrown).toMatchObject({ status: 303 });
		expect((r.thrown as { location: string }).location).toMatch(/^\/settings\?next=/);
		expect(r.resolve).not.toHaveBeenCalled();
	});

	it.each(ADMIN_REQUESTS)('hides %j from signed-in non-mods (404)', async (path, route) => {
		auth.currentUser.mockResolvedValue(MOD_USER);
		auth.accountFor.mockResolvedValue(ACCOUNT);
		mods.isMod.mockResolvedValue(false);
		const r = await run(path, route);
		expect(r.thrown).toMatchObject({ status: 404 });
		expect(r.resolve).not.toHaveBeenCalled();
		expect(r.event.locals.mod).toBe(false);
	});

	it.each(ADMIN_REQUESTS)('lets mods open %j, marked as checked', async (path, route) => {
		auth.currentUser.mockResolvedValue(MOD_USER);
		auth.accountFor.mockResolvedValue(ACCOUNT);
		mods.isMod.mockResolvedValue(true);
		const r = await run(path, route);
		expect(r.thrown).toBeNull();
		expect(r.resolve).toHaveBeenCalledOnce();
		expect(r.event.locals.mod).toBe(true);
		expect(r.response?.headers.get('cache-control')).toBe('private, no-store');
	});

	it('checks by the matched route even when the URL looks harmless', async () => {
		const r = await run('/totally-public', '/admin/wrapped');
		expect(r.thrown).toMatchObject({ status: 303 });
		expect(r.resolve).not.toHaveBeenCalled();
	});

	it('keeps the page to come back to after signing in', async () => {
		const r = await run('/admin/achievements?tab=x', '/admin/achievements');
		expect((r.thrown as { location: string }).location).toBe(
			`/settings?next=${encodeURIComponent('/admin/achievements?tab=x')}`
		);
	});

	it('answers 503 when Discord cannot be asked', async () => {
		auth.currentUser.mockResolvedValue(MOD_USER);
		mods.isMod.mockRejectedValue(new mods.DiscordUnavailable('down'));
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const r = await run('/admin', '/admin');
		expect(r.thrown).toMatchObject({ status: 503 });
		expect(r.resolve).not.toHaveBeenCalled();
		expect(r.event.locals.mod).toBe(false);
	});

	it('passes on unexpected errors from the role check', async () => {
		auth.currentUser.mockResolvedValue(MOD_USER);
		mods.isMod.mockRejectedValue(new TypeError('bug'));
		const r = await run('/admin', '/admin');
		expect(r.thrown).toBeInstanceOf(TypeError);
		expect(r.resolve).not.toHaveBeenCalled();
	});

	it('does not leak a passed check into the next request', async () => {
		auth.currentUser.mockResolvedValue(MOD_USER);
		mods.isMod.mockResolvedValue(true);
		const first = await run('/admin', '/admin');
		expect(first.event.locals.mod).toBe(true);
		const second = await run('/', '/');
		expect(second.event.locals.mod).toBe(false);
	});
});
