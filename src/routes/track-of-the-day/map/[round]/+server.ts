import { error, redirect } from '@sveltejs/kit';
import { todaysPuzzle } from '#lib/server/track-game.ts';
import { trackGameMapHref } from '#lib/links.ts';
import type { RequestHandler } from './$types';

/** Today's track map. Passed on by the site, because its real address has the track's name in it. */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
	const puzzle = await todaysPuzzle();
	if (params.round !== puzzle.round) {
		// From a page that was cached before the puzzle changed.
		setHeaders({ 'cache-control': 'no-store' });
		redirect(307, trackGameMapHref(puzzle.round));
	}
	const map = await fetch(puzzle.map_url);
	if (!map.ok) error(502, "The track map couldn't be loaded.");
	return new Response(await map.arrayBuffer(), {
		headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' }
	});
};
