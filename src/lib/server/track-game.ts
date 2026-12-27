import { error } from '@sveltejs/kit';
import type { Database } from '#lib/database.types.ts';
import { adminClient } from '#lib/server/auth.ts';
import { must } from '#lib/server/queries.ts';
import {
	allClues,
	MAX_GUESSES,
	PHOTO_AFTER,
	rateGuess,
	validGuesses,
	type BoardRow,
	type Boards,
	type GameState,
	type PuzzleInfo
} from '#lib/track-game.ts';

type Puzzle = Database['public']['Tables']['track_game_puzzles']['Row'];
type Circuit = { id: string; name: string; country: string; latitude: number; longitude: number };

/** The game's tables are closed to the public key, so the answer can't be looked up. */
function client() {
	const db = adminClient();
	if (!db) error(503, "Track of the Day isn't set up on this server.");
	return db;
}

/** Today's puzzle, answer included: never send it to the browser as it is. */
export async function todaysPuzzle(): Promise<Puzzle> {
	const [puzzle] = must(await client().rpc('track_game_today'));
	if (!puzzle) error(503, 'There are no circuits to guess yet.');
	return puzzle;
}

/** The part of a puzzle everyone may see. */
export function puzzleInfo(puzzle: Puzzle): PuzzleInfo {
	return { number: puzzle.number, round: puzzle.round };
}

/** For the home page: null when the game isn't available, so the page never breaks. */
export async function puzzleTeaser(): Promise<PuzzleInfo | null> {
	const { data } = (await adminClient()?.rpc('track_game_today')) ?? { data: null };
	const puzzle = data?.[0];
	// No round: the database doesn't have migration 20261228010000 yet.
	return puzzle?.round ? puzzleInfo(puzzle) : null;
}

/** Every circuit that can be guessed, by name. */
export async function circuits(): Promise<(Circuit & { aliases: string[] })[]> {
	const rows = must(
		await client()
			.from('track_game_circuits')
			.select('circuit_id, name, country, aliases, latitude, longitude')
			.order('name')
	);
	return rows.map((r) => ({
		id: r.circuit_id!,
		name: r.name!,
		country: r.country!,
		aliases: (r.aliases ?? []).filter((a) => a !== r.name),
		latitude: r.latitude!,
		longitude: r.longitude!
	}));
}

/** The guesses of a linked driver today, after adding `guess` when there is one. */
export async function driverGuesses(
	guid: string,
	day: string,
	guess: string | null
): Promise<string[]> {
	if (guess)
		return must(
			await client().rpc('track_game_guess', { p_guid: guid, p_day: day, p_circuit: guess })
		);
	const row = must(
		await client()
			.from('track_game_plays')
			.select('guesses')
			.eq('driver_guid', guid)
			.eq('day', day)
			.maybeSingle()
	);
	return row?.guesses ?? [];
}

/** What the player may see after these guesses. */
export async function gameState(
	puzzle: Puzzle,
	all: Circuit[],
	guessed: string[],
	guid: string | null
): Promise<GameState> {
	const answer: Circuit = { ...puzzle, id: puzzle.circuit_id };
	const byId = new Map(all.map((c) => [c.id, c])).set(answer.id, answer);
	const guesses = validGuesses(guessed, answer.id, (id) => byId.has(id)).map((id) =>
		rateGuess(byId.get(id)!, answer)
	);

	const solved = guesses.at(-1)?.tone === 'correct';
	const status = solved ? 'solved' : guesses.length === MAX_GUESSES ? 'failed' : 'playing';
	const over = status !== 'playing';
	const [photo, reward] = await Promise.all([
		over || guesses.length >= PHOTO_AFTER ? photoData(puzzle.preview_url) : null,
		over && guid ? driverReward(guid, puzzle.day) : null
	]);
	return {
		...puzzleInfo(puzzle),
		guid,
		guesses,
		clues: over ? allClues(puzzle) : allClues(puzzle).slice(0, guesses.length),
		photo,
		status,
		answer: over ? { name: puzzle.name, country: puzzle.country, track: puzzle.track_name } : null,
		reward
	};
}

/** The photo itself instead of its address, which has the track's name in it. */
async function photoData(url: string): Promise<string | null> {
	try {
		const res = await fetch(url);
		if (!res.ok) return null;
		return `data:image/webp;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
	} catch {
		return null; // The game works without it.
	}
}

async function driverReward(guid: string, day: string): Promise<GameState['reward']> {
	const row = must(
		await client()
			.from('track_game_results')
			.select('xp, points, streak')
			.eq('driver_guid', guid)
			.eq('day', day)
			.maybeSingle()
	);
	return row && { xp: row.xp ?? 0, points: row.points ?? 0, streak: row.streak ?? 0 };
}

/** The leaderboards of today, this month and all time. */
export async function boards(): Promise<Boards> {
	const day = must(await client().rpc('track_game_day'));
	const board = async (from: string | null): Promise<BoardRow[]> =>
		must(await client().rpc('track_game_board', { p_from: from })).map((r) => ({
			place: r.place,
			guid: r.driver_guid,
			name: r.name,
			hasPage: r.has_page,
			points: r.points,
			played: r.played,
			solved: r.solved,
			avgGuesses: r.avg_guesses,
			streak: r.current_streak,
			bestStreak: r.best_streak
		}));
	const [today, month, all] = await Promise.all([
		board(day),
		board(`${day.slice(0, 8)}01`),
		board(null)
	]);
	return { today, month, all };
}
