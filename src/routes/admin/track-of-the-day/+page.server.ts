import { fail } from '@sveltejs/kit';
import { requireMod, writer } from '#lib/server/admin.ts';
import { must } from '#lib/server/queries.ts';
import { circuits, todaysPuzzle } from '#lib/server/track-game.ts';
import type { Actions, PageServerLoad } from './$types';

// Only mods get here: hooks.server.ts checks the Discord role for every /admin request.

export const load: PageServerLoad = async ({ setHeaders }) => {
	requireMod();
	setHeaders({ 'cache-control': 'private, no-store' });
	const [puzzle, all] = await Promise.all([todaysPuzzle(), circuits()]);
	const plays = () =>
		writer().from('track_game_plays').select('day', { count: 'exact', head: true });
	const [today, finished, total] = await Promise.all([
		plays().eq('day', puzzle.day),
		plays().eq('day', puzzle.day).not('finished_at', 'is', null),
		plays()
	]);
	for (const res of [today, finished, total]) must(res);
	return {
		puzzle: { number: puzzle.number, name: puzzle.name, country: puzzle.country },
		plays: { today: today.count ?? 0, finished: finished.count ?? 0, total: total.count ?? 0 },
		circuits: all.map(({ id, name, country }) => ({ id, name, country }))
	};
};

/** Resets that delete older results too: the mod types "reset" to confirm. */
const TYPED = ['board', 'all'];

const DONE = {
	round: "Today's round starts again. Everyone can guess from the beginning.",
	board: 'The leaderboard is empty, and today’s round starts again.',
	all: 'The game starts again at #1 with a new track.'
};

export const actions: Actions = {
	/** Another track for today; an empty circuit picks a random one. */
	change: async ({ request }) => {
		const circuit = (await request.formData()).get('circuit');
		if (typeof circuit !== 'string') return fail(400, { message: 'Pick a circuit.' });
		const { error: err } = await writer().rpc('track_game_change', { p_circuit: circuit || null });
		if (err) return fail(500, { message: `Changing the track failed: ${err.message}` });
		return { done: 'Today has a new track. Everyone can guess from the beginning.' };
	},

	reset: async ({ request }) => {
		const form = await request.formData();
		const what = form.get('what');
		if (what !== 'round' && what !== 'board' && what !== 'all')
			return fail(400, { message: 'Pick what to reset.' });
		if (TYPED.includes(what) && form.get('confirm') !== 'reset')
			return fail(400, { message: 'Type “reset” to confirm.' });
		const { error: err } = await writer().rpc('track_game_reset', { p_what: what });
		if (err) return fail(500, { message: `Resetting failed: ${err.message}` });
		return { done: DONE[what] };
	}
};
