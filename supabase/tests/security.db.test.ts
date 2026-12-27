/**
 * What anon and authenticated clients can do straight through the Data API, checked against a
 * real database with every migration applied. PostgREST runs each request as the role in the
 * JWT with the claims in request.jwt.claims; these tests do the same inside a transaction
 * that is always rolled back, so they leave no trace.
 *
 * Needs SECURITY_TEST_DATABASE_URL (skipped without it), e.g. a fresh local stack:
 *   supabase start && supabase db reset
 *   SECURITY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres bun run test
 */
import postgres, { type TransactionSql } from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';

const url = process.env.SECURITY_TEST_DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => undefined }) : null;

afterAll(async () => {
	await sql?.end();
});

class Rollback extends Error {}

/** Runs fn in a transaction that is rolled back afterwards, whatever happens. */
async function rolledBack(fn: (tx: TransactionSql) => Promise<void>): Promise<void> {
	try {
		await sql!.begin(async (tx) => {
			await fn(tx);
			throw new Rollback();
		});
	} catch (e) {
		if (!(e instanceof Rollback)) throw e;
	}
}

/** Act as an API client: anon, or authenticated as the given auth user. */
async function as(tx: TransactionSql, role: 'anon' | 'authenticated', sub?: string) {
	const claims = JSON.stringify(sub ? { sub, role } : { role });
	await tx`select set_config('request.jwt.claims', ${claims}, true)`;
	await tx.unsafe(`set local role ${role}`);
}

/** Back to the owner role (for setting up data or reading the truth). */
async function asOwner(tx: TransactionSql) {
	await tx.unsafe('reset role');
	await tx`select set_config('request.jwt.claims', '', true)`;
}

/** The Postgres error code of a statement, or null when it worked. Uses a savepoint. */
async function errorCode(tx: TransactionSql, fn: () => Promise<unknown>): Promise<string | null> {
	await tx`savepoint probe`;
	try {
		await fn();
		await tx`release savepoint probe`;
		return null;
	} catch (e) {
		await tx`rollback to savepoint probe`;
		return (e as { code?: string }).code ?? 'unknown';
	}
}

/** One column of query rows (postgres.js rows are untyped). */
function column(rows: readonly Record<string, unknown>[], name: string): unknown[] {
	return rows.map((r) => r[name]);
}

const DENIED = '42501'; // insufficient_privilege
const CHECK = '23514'; // check_violation

const G = {
	privateRater: '76561190000000001',
	publicRater: '76561190000000002',
	hidden: '76561190000000003',
	visible: '76561190000000004',
	unlinked: '76561190000000005'
};
const U = {
	privateRater: '00000000-0000-4000-8000-000000000001',
	publicRater: '00000000-0000-4000-8000-000000000002',
	hidden: '00000000-0000-4000-8000-000000000003',
	newcomer: '00000000-0000-4000-8000-000000000009'
};

/** A small world: one race, two ratings (one private), drivers with and without profiles. */
async function seed(tx: TransactionSql) {
	const [server] = await tx<{ id: number }[]>`
		insert into public.servers (slug, name, base_url, enabled, listed)
		values ('sec-test', 'Sec test', 'http://127.0.0.1:1', true, true) returning id`;
	const [session] = await tx<{ id: number }[]>`
		insert into public.sessions (server_id, file_name, date, track_name, type, content_hash, format_version)
		values (${server.id}, 'sec_test_race', now() - interval '1 day', 'ks_test', 'RACE', 'sec-test', 5)
		returning id`;
	for (const guid of Object.values(G))
		await tx`
			insert into public.drivers (guid, name, first_seen, last_seen)
			values (${guid}, ${'Driver ' + guid.slice(-1)}, now(), now())`;
	for (const [key, id] of Object.entries(U)) {
		await tx`insert into auth.users (id, email) values (${id}, ${key + '@sec.test'})`;
	}
	const accounts: [string, string, string | null][] = [
		[U.privateRater, '900000000000000001', G.privateRater],
		[U.publicRater, '900000000000000002', G.publicRater],
		[U.hidden, '900000000000000003', G.hidden],
		[U.newcomer, '900000000000000009', G.unlinked]
	];
	for (const [user, discord, guid] of accounts)
		await tx`
			insert into public.accounts (user_id, discord_id, steam_guid, steam_linked_at, steam_link_source)
			values (${user}, ${discord}, ${guid}, now(), 'steam_openid')`;
	await tx`
		insert into public.race_ratings
			(session_id, driver_guid, user_id, car_model, car_fun, car_quality, track_fun, track_quality, clean_racing, comment, public)
		values
			(${session.id}, ${G.privateRater}, ${U.privateRater}, 'ks_car', 1, 2, 3, 4, 5, 'secret words', false),
			(${session.id}, ${G.publicRater}, ${U.publicRater}, 'ks_car', 5, 5, 5, 5, 5, 'loved it', true)`;
	await tx`
		insert into public.driver_settings (steam_guid, display_name, profile_public, bio, youtube, hardware)
		values
			(${G.hidden}, 'Hidden Hank', false, 'my private bio', '@hiddenchannel', '{"wheelbase":"secret"}'),
			(${G.visible}, 'Visible Vera', true, 'my public bio', '@verachannel', null)`;
	await tx`select public.refresh_driver_xp()`;
	return { sessionId: Number(session.id) };
}

describe.skipIf(!sql)('database security (needs SECURITY_TEST_DATABASE_URL)', () => {
	describe('private race ratings', () => {
		it('hide the XP row of a private rating from everyone else', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				for (const [role, sub] of [
					['anon', undefined],
					['authenticated', U.publicRater],
					['authenticated', U.hidden]
				] as const) {
					await as(tx, role, sub);
					const rows = await tx`
						select driver_guid from public.driver_xp_events
						where source = 'community' and session_id = ${sessionId}`;
					expect(column(rows, 'driver_guid')).toEqual([G.publicRater]);
					await asOwner(tx);
				}
			});
		});

		it('still show it to the driver who rated', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				await as(tx, 'authenticated', U.privateRater);
				const rows = await tx`
					select driver_guid from public.driver_xp_events
					where source = 'community' and session_id = ${sessionId} order by driver_guid`;
				expect(column(rows, 'driver_guid')).toEqual([G.privateRater, G.publicRater]);
			});
		});

		it('keep the totals (levels still count the private rating)', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'anon');
				const [lvl] = await tx`
					select community_xp from public.driver_levels where driver_guid = ${G.privateRater}`;
				expect(lvl.community_xp).toBeGreaterThan(0);
			});
		});

		it('show no time for private ratings in race_ratings_public', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				await as(tx, 'anon');
				const rows = await tx`
					select public, driver_guid, comment, updated_at, car_fun
					from public.race_ratings_public where session_id = ${sessionId} order by public`;
				expect(rows).toHaveLength(2);
				const [priv, pub] = rows;
				expect(priv).toMatchObject({
					public: false,
					driver_guid: null,
					comment: null,
					updated_at: null
				});
				expect(priv.car_fun).toBe(1); // scores stay, anonymously
				expect(pub.driver_guid).toBe(G.publicRater);
				expect(pub.updated_at).not.toBeNull();
			});
		});

		it('can no longer be matched to a driver by time (the audit attack)', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				await as(tx, 'anon');
				const matched = await tx`
					select x.driver_guid
					from public.race_ratings_public r
					join public.driver_xp_events x
						on x.session_id = r.session_id and x.source = 'community' and x.earned_at = r.updated_at
					where r.session_id = ${sessionId} and r.public = false`;
				expect(matched).toHaveLength(0);
			});
		});

		it('are not readable from race_ratings itself', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				await as(tx, 'anon');
				expect(
					await errorCode(
						tx,
						() => tx`select * from public.race_ratings where session_id = ${sessionId}`
					)
				).toBe(DENIED);
				await asOwner(tx);
				await as(tx, 'authenticated', U.publicRater);
				const mine =
					await tx`select driver_guid from public.race_ratings where session_id = ${sessionId}`;
				expect(column(mine, 'driver_guid')).toEqual([G.publicRater]);
			});
		});

		it('rating_is_public answers per rating and false for unknown ones', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				await as(tx, 'anon');
				const [r] = await tx`
					select public.rating_is_public(${sessionId}, ${G.privateRater}) as priv,
						public.rating_is_public(${sessionId}, ${G.publicRater}) as pub,
						public.rating_is_public(${sessionId}, ${G.visible}) as none,
						public.rating_is_public(null, null) as nulls`;
				expect(r).toEqual({ priv: false, pub: true, none: false, nulls: false });
			});
		});
	});

	describe('hidden profiles', () => {
		it('keep bio, channels and hardware out of driver_settings for API clients', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				for (const role of ['anon', 'authenticated'] as const) {
					await as(tx, role, role === 'authenticated' ? U.publicRater : undefined);
					for (const col of [
						'bio',
						'youtube',
						'twitch',
						'bluesky',
						'hardware',
						'show_steam',
						'pinned_trophies',
						'pinned_achievements'
					])
						expect(
							await errorCode(tx, () =>
								tx.unsafe(`select ${col} from public.driver_settings limit 1`)
							),
							`${role} reading ${col}`
						).toBe(DENIED);
					expect(await errorCode(tx, () => tx`select * from public.driver_settings limit 1`)).toBe(
						DENIED
					);
					await asOwner(tx);
				}
			});
		});

		it('still show name, nation and switches for everyone', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'anon');
				const rows = await tx`
					select steam_guid, display_name, nation, profile_public, list_as_supporter, wrapped_shared, updated_at
					from public.driver_settings where steam_guid = ${G.hidden}`;
				expect(rows[0]).toMatchObject({ display_name: 'Hidden Hank', profile_public: false });
			});
		});

		it('show details of public profiles only through driver_profiles', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'anon');
				const rows = await tx`
					select steam_guid, bio, youtube from public.driver_profiles
					where steam_guid in (${G.hidden}, ${G.visible})`;
				expect(rows).toEqual([
					{ steam_guid: G.visible, bio: 'my public bio', youtube: '@verachannel' }
				]);
			});
		});

		it('show a hidden profile to its own driver (the settings page)', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'authenticated', U.hidden);
				const rows =
					await tx`select steam_guid, bio from public.driver_profiles where steam_guid = ${G.hidden}`;
				expect(rows).toEqual([{ steam_guid: G.hidden, bio: 'my private bio' }]);
				await asOwner(tx);
				await as(tx, 'authenticated', U.publicRater);
				expect(
					await tx`select 1 from public.driver_profiles where steam_guid = ${G.hidden}`
				).toHaveLength(0);
			});
		});

		it('cannot be found by filtering on hidden columns either', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'anon');
				expect(
					await errorCode(
						tx,
						() => tx`select steam_guid from public.driver_settings where bio like 'my%'`
					)
				).toBe(DENIED);
			});
		});
	});

	describe('saving settings still works', () => {
		it('lets a driver update their own row and return its key', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'authenticated', U.hidden);
				const rows = await tx`
					update public.driver_settings set bio = 'new bio', youtube = null, hardware = null
					where steam_guid = ${G.hidden} returning steam_guid`;
				expect(rows).toEqual([{ steam_guid: G.hidden }]);
				await asOwner(tx);
				const [after] =
					await tx`select bio from public.driver_settings where steam_guid = ${G.hidden}`;
				expect(after.bio).toBe('new bio');
			});
		});

		it('lets a driver create their row', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'authenticated', U.newcomer);
				expect(
					await errorCode(
						tx,
						() =>
							tx`insert into public.driver_settings (steam_guid, bio) values (${G.unlinked}, 'hi')`
					)
				).toBeNull();
			});
		});

		it("does not let a driver touch someone else's row", async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'authenticated', U.publicRater);
				const rows = await tx`
					update public.driver_settings set bio = 'pwned' where steam_guid = ${G.hidden} returning steam_guid`;
				expect(rows).toHaveLength(0);
				expect(
					await errorCode(
						tx,
						() =>
							tx`insert into public.driver_settings (steam_guid, bio) values (${G.visible}, 'x')`
					)
				).toBe(DENIED);
				expect(
					await errorCode(
						tx,
						() =>
							tx`update public.driver_settings set steam_guid = ${G.visible} where steam_guid = ${G.publicRater}`
					)
				).toBe(DENIED);
			});
		});

		it('does not let anon write at all', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'anon');
				expect(await errorCode(tx, () => tx`update public.driver_settings set bio = 'x'`)).toBe(
					DENIED
				);
				expect(
					await errorCode(
						tx,
						() => tx`insert into public.driver_settings (steam_guid) values (${G.unlinked})`
					)
				).toBe(DENIED);
			});
		});
	});

	describe('achievements', () => {
		async function seedAchievements(tx: TransactionSql) {
			await seed(tx);
			await tx`
				insert into public.achievements (key, name, description, category, hidden, edited_by)
				values
					('sec_open', 'Open', 'd', 'special', false, 'Mod Max'),
					('sec_hidden_locked', 'Secret A', 'nobody has this', 'special', true, 'Mod Max'),
					('sec_hidden_held', 'Secret B', 'someone has this', 'special', true, null)`;
			await tx`
				insert into public.driver_achievements (driver_guid, achievement_key, source, awarded_by)
				values (${G.visible}, 'sec_hidden_held', 'admin', 'Mod Max')`;
		}

		it('keep hidden ones secret until someone unlocked them', async () => {
			await rolledBack(async (tx) => {
				await seedAchievements(tx);
				await as(tx, 'anon');
				const keys = column(
					await tx`select key from public.achievements where key like 'sec_%' order by key`,
					'key'
				);
				expect(keys).toEqual(['sec_hidden_held', 'sec_open']);
				const stats = column(
					await tx`select key from public.achievement_stats where key like 'sec_%' order by key`,
					'key'
				);
				expect(stats).toEqual(['sec_hidden_held', 'sec_open']);
			});
		});

		it('keep moderator names out of the API', async () => {
			await rolledBack(async (tx) => {
				await seedAchievements(tx);
				await tx`insert into public.circuits (track_name, updated_by) values ('sec_track', 'Mod Max')`;
				await as(tx, 'anon');
				expect(await errorCode(tx, () => tx`select edited_by from public.achievements`)).toBe(
					DENIED
				);
				expect(
					await errorCode(tx, () => tx`select awarded_by from public.driver_achievements`)
				).toBe(DENIED);
				expect(await errorCode(tx, () => tx`select updated_by from public.circuits`)).toBe(DENIED);
				expect(await errorCode(tx, () => tx`select * from public.achievements`)).toBe(DENIED);
			});
		});

		it('still serve the columns the site reads', async () => {
			await rolledBack(async (tx) => {
				await seedAchievements(tx);
				await as(tx, 'anon');
				const [a] = await tx`
					select key, name, description, category, level, hidden, rule, threshold, icon_url, sort_order, legacy_id, created_at, edited_at
					from public.achievements where key = 'sec_open'`;
				expect(a.name).toBe('Open');
				const [d] = await tx`
					select driver_guid, achievement_key, unlocked_at, source
					from public.driver_achievements where achievement_key = 'sec_hidden_held'`;
				expect(d.driver_guid).toBe(G.visible);
				expect(
					await errorCode(
						tx,
						() => tx`
						select track_name, wikidata_id, match_source, label, summary, opened, country, location,
							latitude, longitude, website, wikipedia_url, racingcircuits_url, image_url,
							image_page_url, image_credit, image_license, synced_at, updated_at
						from public.circuits limit 1`
					)
				).toBeNull();
			});
		});
	});

	describe('legacy Steam links', () => {
		async function signIn(tx: TransactionSql, userId: string, discordId: string) {
			await tx`
				insert into auth.identities (user_id, provider, provider_id, identity_data)
				values (${userId}, 'discord', ${discordId}, ${tx.json({ sub: discordId, full_name: 'Leg' })})`;
		}

		it('are applied on first sign-in and marked as used', async () => {
			await rolledBack(async (tx) => {
				const user = '00000000-0000-4000-8000-0000000000aa';
				await tx`insert into auth.users (id, email) values (${user}, 'leg@sec.test')`;
				await tx`insert into public.legacy_steam_links (discord_id, steam_guid) values ('800000000000000001', '76561190000000077')`;
				await signIn(tx, user, '800000000000000001');
				const [acc] =
					await tx`select steam_guid, steam_link_source from public.accounts where user_id = ${user}`;
				expect(acc).toEqual({ steam_guid: '76561190000000077', steam_link_source: 'legacy' });
				const [link] =
					await tx`select consumed_at from public.legacy_steam_links where discord_id = '800000000000000001'`;
				expect(link.consumed_at).not.toBeNull();
			});
		});

		it('are not applied again after an admin removed the link', async () => {
			await rolledBack(async (tx) => {
				const user = '00000000-0000-4000-8000-0000000000ab';
				await tx`insert into auth.users (id, email) values (${user}, 'leg2@sec.test')`;
				await tx`insert into public.legacy_steam_links (discord_id, steam_guid) values ('800000000000000002', '76561190000000078')`;
				await signIn(tx, user, '800000000000000002');
				await tx`update public.accounts set steam_guid = null, steam_linked_at = null, steam_link_source = null where user_id = ${user}`;
				// The next sign-in refreshes identity_data, which fires the trigger again.
				await tx`
					update auth.identities set identity_data = ${tx.json({ sub: '800000000000000002', full_name: 'Again' })}
					where user_id = ${user}`;
				const [acc] =
					await tx`select steam_guid, discord_name from public.accounts where user_id = ${user}`;
				expect(acc).toEqual({ steam_guid: null, discord_name: 'Again' });
			});
		});

		it('are skipped when that Steam account is linked to someone else', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				const user = '00000000-0000-4000-8000-0000000000ac';
				await tx`insert into auth.users (id, email) values (${user}, 'leg3@sec.test')`;
				await tx`insert into public.legacy_steam_links (discord_id, steam_guid) values ('800000000000000003', ${G.publicRater})`;
				await signIn(tx, user, '800000000000000003');
				const [acc] = await tx`select steam_guid from public.accounts where user_id = ${user}`;
				expect(acc.steam_guid).toBeNull();
			});
		});

		it('ignore other providers', async () => {
			await rolledBack(async (tx) => {
				const user = '00000000-0000-4000-8000-0000000000ad';
				await tx`insert into auth.users (id, email) values (${user}, 'leg4@sec.test')`;
				await tx`
					insert into auth.identities (user_id, provider, provider_id, identity_data)
					values (${user}, 'email', ${user}, ${tx.json({ sub: user })})`;
				expect(await tx`select 1 from public.accounts where user_id = ${user}`).toHaveLength(0);
			});
		});
	});

	describe('links are http(s) only', () => {
		it.each([
			['javascript:alert(1)', CHECK],
			['JAVASCRIPT:alert(1)', CHECK],
			['data:text/html,x', CHECK],
			['vbscript:x', CHECK],
			['//evil.example', CHECK],
			['https://ok.example/replay.gif', null],
			['HTTP://ok.example/', null]
		])('events.replay_url = %j', async (value, expected) => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				expect(
					await errorCode(
						tx,
						() => tx`
						insert into public.events (session_id, idx, type, replay_url) values (${sessionId}, 1, 'COLLISION_WITH_CAR', ${value})`
					)
				).toBe(expected);
			});
		});

		it('allows no link at all', async () => {
			await rolledBack(async (tx) => {
				const { sessionId } = await seed(tx);
				expect(
					await errorCode(
						tx,
						() => tx`
						insert into public.events (session_id, idx, type, replay_url) values (${sessionId}, 1, 'COLLISION_WITH_CAR', null)`
					)
				).toBeNull();
			});
		});

		it.each([
			['sign_up_url', 'javascript:alert(1)', CHECK],
			['info_url', 'javascript:alert(1)', CHECK],
			['sign_up_url', 'https://forms.example/x', null],
			['info_url', null, null]
		])('championships.%s = %j', async (col, value, expected) => {
			await rolledBack(async (tx) => {
				expect(
					await errorCode(tx, () =>
						tx.unsafe(
							`insert into public.championships (slug, name, ${col}) values ('sec-x', 'X', $1)`,
							[value]
						)
					)
				).toBe(expected);
			});
		});

		it.each([
			[
				'content_cars',
				`insert into public.content_cars (name, model, download_url) values ('X', 'sec_x', $1)`
			],
			[
				'content_tracks',
				`insert into public.content_tracks (track_name, track_title, name, download_url) values ('sec_x', 'X', 'X', $1)`
			]
		])('%s.download_url refuses javascript:', async (_t, query) => {
			await rolledBack(async (tx) => {
				expect(await errorCode(tx, () => tx.unsafe(query, ['javascript:alert(1)']))).toBe(CHECK);
				expect(
					await errorCode(tx, () => tx.unsafe(query, ['https://www.overtake.gg/downloads/x/']))
				).toBeNull();
			});
		});
	});

	describe('storage buckets', () => {
		it('allow only the expected types and sizes (no SVG or HTML)', async () => {
			const rows = await sql!`
				select id, public, allowed_mime_types, file_size_limit from storage.buckets
				where id in ('achievements', 'posters', 'trophies', 'wrapped') order by id`.catch(() => null);
			if (!rows) return; // storage not running on this stack
			expect(rows.map((r) => ({ ...r, file_size_limit: Number(r.file_size_limit) }))).toEqual([
				{
					id: 'achievements',
					public: true,
					allowed_mime_types: ['image/webp', 'image/png'],
					file_size_limit: 1048576
				},
				{
					id: 'posters',
					public: true,
					allowed_mime_types: ['image/webp', 'image/jpeg', 'image/png'],
					file_size_limit: 5242880
				},
				{
					id: 'trophies',
					public: true,
					allowed_mime_types: ['model/gltf-binary'],
					file_size_limit: 20971520
				},
				{
					id: 'wrapped',
					public: false,
					allowed_mime_types: ['image/webp', 'application/json'],
					file_size_limit: 5242880
				}
			]);
		});

		it('have no write policies for API clients', async () => {
			const rows = await sql!`
				select policyname from pg_policies
				where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
					and roles && array['anon', 'authenticated', 'public']::name[]`.catch(() => []);
			expect(rows).toEqual([]);
		});
	});

	describe('schema-wide rules', () => {
		it('every table in public has row level security on', async () => {
			const rows = await sql!`
				select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
				where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`;
			expect(column(rows, 'relname')).toEqual([]);
		});

		it('API clients have no table-wide write privilege anywhere in public', async () => {
			const rows = await sql!`
				select c.relname, r.rolname, p.priv
				from pg_class c
				join pg_namespace n on n.oid = c.relnamespace
				cross join (values ('anon'), ('authenticated')) r(rolname)
				cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
				where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
					and has_table_privilege(r.rolname, c.oid, p.priv)
					-- Inserts checked by policies (own row only).
					and not (c.relname = 'race_ratings' and r.rolname = 'authenticated' and p.priv in ('INSERT', 'DELETE'))
				order by 1, 2, 3`;
			expect(rows).toEqual([]);
		});

		it('only the intended security definer functions are callable by API clients', async () => {
			const rows = await sql!`
				select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
				where n.nspname = 'public' and p.prosecdef
					and (has_function_privilege('anon', p.oid, 'execute')
						or has_function_privilege('authenticated', p.oid, 'execute'))
				order by 1`;
			expect(column(rows, 'proname').map(String).sort()).toEqual(
				['can_rate_race', 'current_steam_guid', 'rating_is_public'].sort()
			);
		});

		it('every security definer function pins its search_path', async () => {
			const rows = await sql!`
				select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
				where n.nspname = 'public' and p.prosecdef
					and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`;
			expect(rows).toEqual([]);
		});

		it("views run with the reader's rights, except the two meant not to", async () => {
			const rows = await sql!`
				select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
				where n.nspname = 'public' and c.relkind = 'v'
					and not coalesce('security_invoker=true' = any(c.reloptions), false)
				order by 1`;
			expect(column(rows, 'relname')).toEqual(['driver_profiles', 'race_ratings_public']);
		});

		it('accounts and legacy links are out of reach', async () => {
			await rolledBack(async (tx) => {
				await seed(tx);
				await as(tx, 'anon');
				expect(await errorCode(tx, () => tx`select * from public.accounts`)).toBe(DENIED);
				expect(await errorCode(tx, () => tx`select * from public.legacy_steam_links`)).toBe(DENIED);
				await asOwner(tx);
				await as(tx, 'authenticated', U.publicRater);
				const mine = await tx`select user_id from public.accounts`;
				expect(column(mine, 'user_id')).toEqual([U.publicRater]);
				expect(
					await errorCode(
						tx,
						() =>
							tx`update public.accounts set steam_guid = ${G.hidden} where user_id = ${U.publicRater}`
					)
				).toBe(DENIED);
			});
		});
	});
});
