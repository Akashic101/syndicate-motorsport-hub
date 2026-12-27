import { circuits, todaysPuzzle } from '#lib/server/track-game.ts';
import type { PageServerLoad } from './$types';

/** The same page for everyone; the visitor's own game comes from ./play. */
export const load: PageServerLoad = async ({ setHeaders }) => {
	const [puzzle, all] = await Promise.all([todaysPuzzle(), circuits()]);
	// Short, so the new puzzle shows soon after midnight.
	setHeaders({ 'cache-control': 'public, max-age=30' });
	return {
		day: puzzle.day,
		number: puzzle.number,
		options: all.map(({ id, name, country, aliases }) => ({ id, name, country, aliases }))
	};
};
