import { describe, expect, it } from 'vitest';
import {
	hasRole,
	isAdminPath,
	isAdminRequest,
	isAdminRoute,
	modDiscordId,
	normalisePath
} from './mods.ts';

const MOD = '830821073171251230';
const ACCOUNT_ID = '111111111111111111';
const IDENTITY_ID = '222222222222222222';

describe('modDiscordId', () => {
	it('prefers the account, then the Discord identity', () => {
		const user = {
			user_metadata: {},
			identities: [{ provider: 'discord', id: IDENTITY_ID }]
		};
		expect(modDiscordId(user, { discord_id: ACCOUNT_ID })).toBe(ACCOUNT_ID);
		expect(modDiscordId(user, null)).toBe(IDENTITY_ID);
	});

	it('never trusts user_metadata, which every user can write themselves', () => {
		// supabase.auth.updateUser({ data: { provider_id: MOD_ID } }) must not make anyone a mod.
		const forged = { provider_id: MOD, sub: MOD, provider: 'discord', discord_id: MOD };
		expect(modDiscordId({ user_metadata: forged }, null)).toBeNull();
		expect(modDiscordId({ user_metadata: forged, identities: [] }, null)).toBeNull();
		expect(modDiscordId({ user_metadata: forged, identities: null }, null)).toBeNull();
	});

	it('ignores identities of other providers', () => {
		const user = {
			user_metadata: { provider_id: MOD },
			identities: [
				{ provider: 'email', id: MOD },
				{ provider: 'github', id: MOD }
			]
		};
		expect(modDiscordId(user, null)).toBeNull();
	});

	it('uses the account even when metadata says otherwise', () => {
		const user = { user_metadata: { provider_id: MOD }, identities: [] };
		expect(modDiscordId(user, { discord_id: ACCOUNT_ID })).toBe(ACCOUNT_ID);
	});

	it('falls back to the identity when the account id is not a snowflake', () => {
		const user = { user_metadata: {}, identities: [{ provider: 'discord', id: IDENTITY_ID }] };
		expect(modDiscordId(user, { discord_id: '' })).toBe(IDENTITY_ID);
		expect(modDiscordId(user, { discord_id: 'abc' })).toBe(IDENTITY_ID);
	});

	it.each(['', '../x', '123', 'abc', `${MOD}x`, ' 830821073171251230', '1'.repeat(26)])(
		'ignores %j, which is not a Discord id',
		(id) => {
			expect(modDiscordId({ user_metadata: {} }, { discord_id: id })).toBeNull();
			expect(
				modDiscordId({ user_metadata: {}, identities: [{ provider: 'discord', id }] }, null)
			).toBeNull();
		}
	);

	it('ignores non-string ids', () => {
		const identities = [{ provider: 'discord', id: Number(MOD) as unknown as string }];
		expect(modDiscordId({ user_metadata: {}, identities }, null)).toBeNull();
	});
});

describe('hasRole', () => {
	it('needs one of the allowed roles', () => {
		expect(hasRole(['1', MOD], [MOD])).toBe(true);
		expect(hasRole([MOD], ['9', MOD])).toBe(true);
		expect(hasRole(['1', '2'], [MOD])).toBe(false);
		expect(hasRole([], [MOD])).toBe(false);
		expect(hasRole([MOD], [])).toBe(false);
	});

	it('compares whole ids only', () => {
		expect(hasRole([MOD.slice(0, -1)], [MOD])).toBe(false);
		expect(hasRole([`${MOD}0`], [MOD])).toBe(false);
	});
});

describe('normalisePath', () => {
	it('leaves plain paths alone (apart from case)', () => {
		expect(normalisePath('/drivers/76561198000000001')).toBe('/drivers/76561198000000001');
		expect(normalisePath('/Admin')).toBe('/admin');
	});

	it('decodes percent-encoding, repeatedly', () => {
		expect(normalisePath('/%61dmin')).toBe('/admin');
		expect(normalisePath('/%2561dmin')).toBe('/admin');
		expect(normalisePath('/%252561dmin')).toBe('/admin');
		expect(normalisePath('/%41%44%4D%49%4E')).toBe('/admin');
	});

	it('folds backslashes and repeated slashes', () => {
		expect(normalisePath('//admin')).toBe('/admin');
		expect(normalisePath('/\\admin')).toBe('/admin');
		expect(normalisePath('/admin%2Fachievements')).toBe('/admin/achievements');
		expect(normalisePath('/admin%5Cachievements')).toBe('/admin/achievements');
	});

	it('keeps what decoded so far when a literal % is left', () => {
		expect(normalisePath('/tracks/ks_50%25')).toBe('/tracks/ks_50%');
		expect(normalisePath('/a%')).toBe('/a%');
		expect(normalisePath('/%E0%A4%A')).toBe('/%e0%a4%a');
	});
});

describe('isAdminPath', () => {
	it('covers /admin and everything below it only', () => {
		expect(isAdminPath('/admin')).toBe(true);
		expect(isAdminPath('/admin/')).toBe(true);
		expect(isAdminPath('/admin/achievements')).toBe(true);
		expect(isAdminPath('/admin/achievements/__data.json')).toBe(true);
		expect(isAdminPath('/administrator')).toBe(false);
		expect(isAdminPath('/drivers/admin')).toBe(false);
		expect(isAdminPath('/')).toBe(false);
		expect(isAdminPath('/settings')).toBe(false);
	});

	// Each of these reached the admin pages without the mod check before the fix.
	it.each([
		'/%61dmin',
		'/%61dmin/achievements',
		'/%61dmin/achievements/__data.json',
		'/a%64min/championships',
		'/%61%64%6d%69%6e/wrapped',
		'/%2561dmin/circuits',
		'/ADMIN/achievements',
		'/Admin',
		'//admin/achievements',
		'/\\admin',
		'/admin%2Fachievements'
	])('catches the encoded or folded form %j', (path) => {
		expect(isAdminPath(path)).toBe(true);
	});

	it('is not fooled by look-alikes', () => {
		expect(isAdminPath('/%61dministrator')).toBe(false);
		expect(isAdminPath('/tracks/admin%25')).toBe(false);
	});
});

describe('isAdminRoute', () => {
	it.each([
		'/admin',
		'/admin/achievements',
		'/admin/achievements/edit/[key]',
		'/admin/achievements/new',
		'/admin/achievements/award',
		'/admin/achievements/check',
		'/admin/championships',
		'/admin/circuits',
		'/admin/wrapped',
		'/(app)/admin',
		'/(app)/admin/circuits',
		'/(a)/(b)/admin/wrapped'
	])('is true for %j', (id) => {
		expect(isAdminRoute(id)).toBe(true);
	});

	it.each([
		null,
		undefined,
		'',
		'/',
		'/administrator',
		'/drivers/[guid]',
		'/drivers/[guid]/wrapped',
		'/settings',
		'/(admin)',
		'/(admin)/settings'
	])('is false for %j', (id) => {
		expect(isAdminRoute(id)).toBe(false);
	});
});

describe('isAdminRequest', () => {
	it('goes by the matched route, whatever the URL looked like', () => {
		expect(isAdminRequest('/%61dmin/achievements', '/admin/achievements')).toBe(true);
		expect(isAdminRequest('/something-else', '/admin/wrapped')).toBe(true);
	});

	it('also goes by the path when no route matched', () => {
		expect(isAdminRequest('/admin/nope', null)).toBe(true);
		expect(isAdminRequest('/%61dmin/nope', null)).toBe(true);
	});

	it('leaves public requests alone', () => {
		expect(isAdminRequest('/', '/')).toBe(false);
		expect(isAdminRequest('/drivers/1', '/drivers/[guid]')).toBe(false);
		expect(isAdminRequest('/nope', null)).toBe(false);
	});
});
