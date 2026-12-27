/**
 * Track of the Day in the database: secrecy, guesses, streaks, XP and the leaderboard. Runs in
 * transactions that are rolled back. Needs SECURITY_TEST_DATABASE_URL, see security.db.test.ts.
 */
import postgres, { type TransactionSql } from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';

const url = process.env.SECURITY_TEST_DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => undefined }) : null;

afterAll(async () => {
	await sql?.end();
});

class Rollback extends Error {}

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

const A = '76561190000000011';
const HIDDEN = '76561190000000012';

/** Seven circuits we have raced at, and no games yet. */
async function seed(tx: TransactionSql) {
	await tx`delete from public.track_game_puzzles`;
	await tx`delete from public.circuits`;
	const [server] = await tx<{ id: number }[]>`
		insert into public.servers (slug, name, base_url)
		values ('game-test', 'Game test', 'http://127.0.0.1:1') returning id`;
	for (let i = 1; i <= 7; i++) {
		const name = `game_test_${i}`;
		await tx`
			insert into public.sessions (server_id, file_name, date, track_name, type, content_hash, format_version)
			values (${server.id}, ${name}, now(), ${name}, 'RACE', ${name}, 5)`;
		await tx`
			insert into public.circuits (track_name, wikidata_id, label, country, latitude, longitude)
			values (${name}, ${'Q' + i}, ${'Circuit ' + i}, 'Testland', ${i}, ${i})`;
		await tx`
			insert into public.content_tracks (track_name, track_config, name, track_title, map_url, preview_url)
			values (${name}, '', ${name}, ${name}, 'https://x.test/map', 'https://x.test/photo')`;
	}
}

type Today = { day: string; number: number; circuit_id: string; round: string };
const today = async (tx: TransactionSql) =>
	(
		await tx<Today[]>`select day::text, number, circuit_id, round from public.track_game_today()`
	)[0];
const guess = async (tx: TransactionSql, guid: string, day: string, id: string) =>
	(await tx`select public.track_game_guess(${guid}, ${day}, ${id}) as g`)[0].g as string[];

describe.skipIf(!sql)('Track of the Day (needs SECURITY_TEST_DATABASE_URL)', () => {
	it('is closed to the public key', async () => {
		await rolledBack(async (tx) => {
			for (const role of ['anon', 'authenticated'])
				for (const query of [
					'select * from public.track_game_puzzles',
					'select * from public.track_game_plays',
					'select * from public.track_game_circuits',
					'select * from public.track_game_results',
					'select * from public.track_game_today()',
					'select * from public.track_game_board(null)',
					"select public.track_game_guess('x', now()::date, 'Q1')",
					'select public.track_game_change(null)',
					"select public.track_game_reset('all')",
					'select public.track_game_create(1, null, null)'
				]) {
					await tx`savepoint probe`;
					await tx.unsafe(`set local role ${role}`);
					await expect(tx.unsafe(query)).rejects.toMatchObject({ code: '42501' });
					await tx`rollback to savepoint probe`;
				}
		});
	});

	it('works for the service role and keeps one puzzle per day', async () => {
		await rolledBack(async (tx) => {
			await seed(tx);
			await tx.unsafe('set local role service_role');
			const first = await today(tx);
			expect(first.number).toBe(1);
			expect(await today(tx)).toEqual(first);
			expect(await guess(tx, A, first.day, first.circuit_id)).toEqual([first.circuit_id]);
			expect(await tx`select * from public.track_game_board(null)`).toHaveLength(1);
		});
	});

	it('uses every circuit before repeating one', async () => {
		await rolledBack(async (tx) => {
			await seed(tx);
			const seen: string[] = [];
			for (let i = 0; i < 8; i++) {
				seen.push((await today(tx)).circuit_id);
				await tx`update public.track_game_puzzles set day = day - 1 where day <= public.track_game_day() and day > public.track_game_day() - 100 and number = ${i + 1}`;
				// Push older days further back, so each stays unique.
				await tx`update public.track_game_puzzles set day = public.track_game_day() - (100 - number)`;
			}
			expect(new Set(seen.slice(0, 7)).size).toBe(7);
			expect(seen[7]).toBe(seen[0]);
		});
	});

	it('stores valid guesses only, and none after the end', async () => {
		await rolledBack(async (tx) => {
			await seed(tx);
			const { day, circuit_id: answer } = await today(tx);
			const wrong = [1, 2, 3, 4, 5, 6, 7].map((i) => `Q${i}`).filter((q) => q !== answer);
			await guess(tx, A, day, wrong[0]);
			await guess(tx, A, day, wrong[0]);
			await guess(tx, A, day, 'Q999');
			expect(await guess(tx, A, day, wrong[1])).toEqual(wrong.slice(0, 2));
			for (const w of wrong.slice(2)) await guess(tx, A, day, w);
			expect(await guess(tx, A, day, answer)).toEqual(wrong);
			const [r] = await tx`select solved, points, xp from public.track_game_results`;
			expect(r).toMatchObject({ solved: false, points: 0, xp: 10 });
			expect(await guess(tx, HIDDEN, '2020-01-01', answer)).toEqual([]);
		});
	});

	/** Today's game plus an older one, both solved by A. Returns today's puzzle. */
	async function played(tx: TransactionSql) {
		await seed(tx);
		await today(tx);
		await tx`update public.track_game_puzzles set day = day - 1`;
		await tx`
			insert into public.track_game_plays (day, driver_guid, guesses, solved, finished_at)
			select day, ${A}, array[circuit_id], true, now() from public.track_game_puzzles`;
		const puzzle = await today(tx);
		await guess(tx, A, puzzle.day, puzzle.circuit_id);
		await tx.unsafe('set local role service_role');
		return puzzle;
	}
	const plays = async (tx: TransactionSql) =>
		(await tx<{ n: number }[]>`select count(*)::int as n from public.track_game_plays`)[0].n;

	it('changes the track, keeping the number and older results', async () => {
		await rolledBack(async (tx) => {
			const before = await played(tx);
			await tx`select public.track_game_change(null)`;
			const random = await today(tx);
			expect(random.number).toBe(2);
			expect(random.circuit_id).not.toBe(before.circuit_id);
			expect(random.round).not.toBe(before.round);
			expect(await plays(tx)).toBe(1);

			await tx`select public.track_game_change(${before.circuit_id})`;
			expect(await today(tx)).toMatchObject({ number: 2, circuit_id: before.circuit_id });
			await tx`savepoint probe`;
			await expect(tx`select public.track_game_change('Q999')`).rejects.toThrow('Unknown circuit');
			await tx`rollback to savepoint probe`;
			expect(await today(tx)).toMatchObject({ number: 2, circuit_id: before.circuit_id });
		});
	});

	it.each([
		['round', 1],
		['board', 0]
	])('reset %s keeps the track and starts a new round', async (what, left) => {
		await rolledBack(async (tx) => {
			const before = await played(tx);
			await tx`select public.track_game_reset(${what})`;
			const after = await today(tx);
			expect(after).toMatchObject({ number: 2, circuit_id: before.circuit_id });
			expect(after.round).not.toBe(before.round);
			expect(await plays(tx)).toBe(left);
		});
	});

	it('reset all starts again at #1 with another track, and the XP goes too', async () => {
		await rolledBack(async (tx) => {
			const before = await played(tx);
			await tx`select public.track_game_reset('all')`;
			const after = await today(tx);
			expect(after.number).toBe(1);
			expect(after.circuit_id).not.toBe(before.circuit_id);
			expect(await plays(tx)).toBe(0);
			await tx.unsafe('reset role');
			await tx`select public.refresh_driver_xp()`;
			expect(await tx`select 1 from public.driver_xp_events where source = 'game'`).toHaveLength(0);
		});
	});

	it('counts streaks, XP and the leaderboard, without private profiles', async () => {
		await rolledBack(async (tx) => {
			await seed(tx);
			const { day, circuit_id: answer } = await today(tx);
			await tx`
				insert into public.track_game_puzzles
				select (p.day - n), 1000 + n, p.circuit_id, p.name, p.country, p.latitude, p.longitude, p.opened,
					p.layout_year, p.track_name, p.track_config, p.length_m, p.map_url, p.preview_url, p.races,
					p.first_race, p.last_winner
				from public.track_game_puzzles p, generate_series(1, 8) n`;
			// Six days in a row before today, then a gap, then one more.
			for (const n of [1, 2, 3, 4, 5, 6, 8])
				await tx`
					insert into public.track_game_plays (day, driver_guid, guesses, solved, finished_at)
					values (${day}::date - ${n}::int, ${A}, ${[answer]}, true, now())`;
			await tx`insert into public.driver_settings (steam_guid, profile_public) values (${HIDDEN}, false)`;
			await guess(tx, A, day, answer);
			await guess(tx, HIDDEN, day, answer);

			const board = await tx`select * from public.track_game_board(null)`;
			expect(board).toHaveLength(1);
			expect(board[0]).toMatchObject({
				driver_guid: A,
				points: 48,
				played: 8,
				current_streak: 7,
				best_streak: 7
			});

			await tx`select public.refresh_driver_xp()`;
			const [level] = await tx`
				select xp, game_xp from public.driver_levels where driver_guid = ${A}`;
			// Eight solved at the first guess (10 + 10 + 5 × 3), and one full week.
			expect(level).toEqual({ xp: 8 * 35 + 50, game_xp: 8 * 35 + 50 });

			await tx`set local role anon`;
			const rows = await tx<{ driver_guid: string }[]>`
				select distinct driver_guid from public.driver_xp_events
				where source = 'game' and driver_guid in (${A}, ${HIDDEN})`;
			expect(rows.map((r) => r.driver_guid)).toEqual([A]);
		});
	});
});
