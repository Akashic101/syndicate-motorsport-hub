import { sessionCard } from '#lib/server/og/cards.ts';
import { cardResponse } from '#lib/server/og/render.ts';
import type { RequestHandler } from './$types';

/** Link preview image (Open Graph, 1200×630). */
export const GET: RequestHandler = async ({ params }) =>
	cardResponse(await sessionCard(params.server, params.file));
