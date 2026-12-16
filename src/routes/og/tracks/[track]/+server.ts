import { trackCard } from '#lib/server/og/cards.ts';
import { cardResponse } from '#lib/server/og/render.ts';
import type { RequestHandler } from './$types';

/** Link preview image (Open Graph, 1200×630). */
export const GET: RequestHandler = async ({ params, url }) =>
	cardResponse(await trackCard(params.track, url.searchParams.get('config') ?? ''));
