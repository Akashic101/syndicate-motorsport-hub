import { error, json } from '@sveltejs/kit';
import { adminClient } from '#lib/server/auth.ts';
import { WRAPPED_YEAR } from '#lib/wrapped.ts';
import type { RequestHandler } from './$types';

/** The signed-in member reached card `card` (1-based) of their own Wrapped. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const session = await locals.session();
	const guid = session?.account?.steam_guid;
	if (!guid) error(401, 'Sign in first');
	const body = (await request.json().catch(() => null)) as { card?: unknown } | null;
	const card = Number(body?.card);
	if (!Number.isInteger(card) || card < 1 || card > 100) error(400, 'Bad card');
	const db = adminClient();
	if (db) {
		const { error: err } = await db.rpc('record_wrapped_progress', {
			p_guid: guid,
			p_year: WRAPPED_YEAR,
			p_card: card
		});
		if (err) console.error('record_wrapped_progress:', err.message);
	}
	return json({ ok: true });
};
