import { error, json } from '@sveltejs/kit';
import { circuits, driverGuesses, gameState, todaysPuzzle } from '#lib/server/track-game.ts';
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
	const { day, guess = null, guesses = [] } = body ?? {};
	if (typeof day !== 'string' || (guess !== null && !isId(guess))) error(400, 'Invalid guess.');
	if (!Array.isArray(guesses) || guesses.length > MAX_GUESSES || !guesses.every(isId))
		error(400, 'Invalid guesses.');

	const [puzzle, all, session] = await Promise.all([todaysPuzzle(), circuits(), locals.session()]);
	if (day !== puzzle.day) error(409, 'A new puzzle has started.');

	const guid = session?.account?.steam_guid ?? null;
	const guessed = guid
		? await driverGuesses(guid, puzzle.day, guess)
		: guess
			? [...guesses, guess]
			: guesses;
	return json(await gameState(puzzle, all, guessed, guid));
};
