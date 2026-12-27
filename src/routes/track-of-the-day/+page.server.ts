import { circuits, puzzleInfo, todaysPuzzle } from '#lib/server/track-game.ts';
import type { PageServerLoad } from './$types';

/** The same page for everyone; the visitor's own game comes from ./play. */
export const load: PageServerLoad = async ({ setHeaders }) => {
	const [puzzle, all] = await Promise.all([todaysPuzzle(), circuits()]);
	// Short, so a new puzzle shows soon after midnight or a reset.
	setHeaders({ 'cache-control': 'public, max-age=30' });
	return {
		puzzle: puzzleInfo(puzzle),
		options: all.map(({ id, name, country, aliases }) => ({ id, name, country, aliases }))
	};
};
