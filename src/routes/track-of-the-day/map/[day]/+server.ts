import { error } from '@sveltejs/kit';
import { todaysPuzzle } from '#lib/server/track-game.ts';
import type { RequestHandler } from './$types';

/** Today's track map. Passed on by the site, because its real address has the track's name in it. */
export const GET: RequestHandler = async ({ params }) => {
	const puzzle = await todaysPuzzle();
	if (params.day !== puzzle.day) error(404, 'Not found');
	const map = await fetch(puzzle.map_url);
	if (!map.ok) error(502, "The track map couldn't be loaded.");
	return new Response(await map.arrayBuffer(), {
		headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' }
	});
};
