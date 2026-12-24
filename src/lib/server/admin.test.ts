import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => {
	const s: { locals: { mod: boolean }; client: object | null } = {
		locals: { mod: false },
		client: { marker: 'service-role' }
	};
	return s;
});
vi.mock('$app/server', () => ({ getRequestEvent: () => ({ locals: state.locals }) }));
vi.mock('#lib/server/auth.ts', () => ({
	adminClient: vi.fn(() => state.client),
	displayName: vi.fn(() => 'Mod')
}));
// The real module creates a client from SUPABASE_URL / SUPABASE_ANON_KEY on import, which
// fails wherever those aren't set (CI).
vi.mock('#lib/server/supabase.ts', () => ({ supabase: { marker: 'anon' } }));

const { modClient, requireMod, writer } = await import('./admin.ts');

beforeEach(() => {
	state.locals = { mod: false };
	state.client = { marker: 'service-role' };
});

function statusOf(fn: () => unknown): number | null {
	try {
		fn();
		return null;
	} catch (e) {
		return (e as { status?: number }).status ?? -1;
	}
}

describe('requireMod', () => {
	it('passes only when the hook marked the request as a mod one', () => {
		expect(statusOf(() => requireMod({ mod: true }))).toBeNull();
		expect(statusOf(() => requireMod({ mod: false }))).toBe(404);
	});

	it.each([undefined, null, 1, 'true', {}, []])('refuses mod=%j (only true counts)', (mod) => {
		expect(statusOf(() => requireMod({ mod } as never))).toBe(404);
	});

	it('reads the current request by default', () => {
		expect(statusOf(() => requireMod())).toBe(404);
		state.locals = { mod: true };
		expect(statusOf(() => requireMod())).toBeNull();
	});
});

describe('writer', () => {
	it('hands out the service-role client to a checked mod', () => {
		state.locals = { mod: true };
		expect(writer()).toEqual({ marker: 'service-role' });
	});

	it('refuses requests that did not pass the mod check (404)', () => {
		expect(statusOf(() => writer())).toBe(404);
	});

	it('refuses before even looking at the key', async () => {
		const { adminClient } = await import('#lib/server/auth.ts');
		vi.mocked(adminClient).mockClear();
		statusOf(() => writer());
		expect(adminClient).not.toHaveBeenCalled();
	});

	it('answers 503 for a mod when the service-role key is not set', () => {
		state.locals = { mod: true };
		state.client = null;
		expect(statusOf(() => writer())).toBe(503);
	});
});

describe('modClient', () => {
	it('returns the client, or null when the key is not set, for mods', () => {
		state.locals = { mod: true };
		expect(modClient()).toEqual({ marker: 'service-role' });
		state.client = null;
		expect(modClient()).toBeNull();
	});

	it('refuses everyone else', () => {
		expect(statusOf(() => modClient())).toBe(404);
	});
});
