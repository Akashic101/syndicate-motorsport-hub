import { error, json } from '@sveltejs/kit';
import {
	circuits,
	driverGuesses,
	gameState,
	puzzleInfo,
	todaysPuzzle
} from '#lib/server/track-game.ts';
import { MAX_GUESSES } from '#lib/track-game.ts';
import type { RequestHandler } from './$types';

const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= 32;

/**
 * The visitor's game, after `guess` when there is one. A linked driver's guesses are stored in
 * the database. Everyone else sends the guesses kept in their browser (`guesses`).
 */
export const POST: RequestHandler = async ({ request, locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const { round, guess = null, guesses = [] } = body ?? {};
	if (typeof round !== 'string' || (guess !== null && !isId(guess))) error(400, 'Invalid guess.');
	if (!Array.isArray(guesses) || guesses.length > MAX_GUESSES || !guesses.every(isId))
		error(400, 'Invalid guesses.');

	const [puzzle, all, session] = await Promise.all([todaysPuzzle(), circuits(), locals.session()]);
	// Midnight has passed or a mod started a new round: tell the page which puzzle it is now.
	if (round !== puzzle.round) return json(puzzleInfo(puzzle), { status: 409 });

	const guid = session?.account?.steam_guid ?? null;
	const guessed = guid
		? await driverGuesses(guid, puzzle.day, guess)
		: guess
			? [...guesses, guess]
			: guesses;
	return json(await gameState(puzzle, all, guessed, guid));
};
