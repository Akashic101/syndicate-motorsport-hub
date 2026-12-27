import { json } from '@sveltejs/kit';
import { boards } from '#lib/server/track-game.ts';
import type { RequestHandler } from './$types';

/** The leaderboards. Not cached, so players see their result right after finishing. */
export const GET: RequestHandler = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return json(await boards());
};
