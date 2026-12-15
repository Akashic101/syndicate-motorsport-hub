import { json } from '@sveltejs/kit';
import { liveServers } from '#lib/server/live.ts';
import type { RequestHandler } from './$types';

/** What's on the servers right now (the home page asks every minute, every 15 s with a card open). */
export const GET: RequestHandler = async ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'public, max-age=10, s-maxage=15' });
	return json(await liveServers());
};
