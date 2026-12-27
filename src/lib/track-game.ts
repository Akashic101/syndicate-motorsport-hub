import { fold } from '#lib/driver-search.ts';

/**
 * Track of the Day: the rules of the game, shared by the server and the page. The answer never
 * leaves the server before a game is over; the browser only gets a GameState.
 */

export const MAX_GUESSES = 6;

/** A circuit that can be guessed. */
export type CircuitOption = { id: string; name: string; country: string; aliases: string[] };

export type Tone = 'far' | 'closer' | 'close' | 'correct';

export type Guess = {
	id: string;
	name: string;
	/** Distance to the answer, rounded; 0 for the answer itself. */
	km: number;
	/** Which way the answer is, seen from the guess; null for the answer itself. */
	arrow: string | null;
	tone: Tone;
};

export type Clue = { label: string; value: string };

/** Today's puzzle, without the answer. `round` changes whenever the game starts afresh. */
export type PuzzleInfo = { number: number; round: string };

export type GameState = PuzzleInfo & {
	/** The linked driver whose game this is; null when it only lives in this browser. */
	guid: string | null;
	guesses: Guess[];
	clues: Clue[];
	/** The preview photo as a data URL, once it has been unlocked. */
	photo: string | null;
	status: 'playing' | 'solved' | 'failed';
	/** Only when the game is over. */
	answer: { name: string; country: string; track: string } | null;
	/** A linked driver's finished game. */
	reward: { xp: number; points: number; streak: number } | null;
};

export type BoardRow = {
	place: number;
	guid: string;
	name: string;
	hasPage: boolean;
	points: number;
	played: number;
	solved: number;
	avgGuesses: number | null;
	streak: number;
	bestStreak: number;
};

export const BOARD_PERIODS = { today: 'Today', month: 'This month', all: 'All time' } as const;
export type BoardPeriod = keyof typeof BOARD_PERIODS;
export type Boards = Record<BoardPeriod, BoardRow[]>;

type Point = { latitude: number; longitude: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(a: Point, b: Point): number {
	const h =
		Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
		Math.cos(rad(a.latitude)) *
			Math.cos(rad(b.latitude)) *
			Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const ARROWS = ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'];

/** The compass direction to set off in from `a` to get to `b`, as an arrow (north is up). */
export function directionArrow(a: Point, b: Point): string {
	const dLon = rad(b.longitude - a.longitude);
	const y = Math.sin(dLon) * Math.cos(rad(b.latitude));
	const x =
		Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) -
		Math.sin(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.cos(dLon);
	const degrees = (Math.atan2(y, x) * 180) / Math.PI + 360;
	return ARROWS[Math.round(degrees / 45) % 8];
}

export function rateGuess(
	guess: Point & { id: string; name: string },
	answer: Point & { id: string }
): Guess {
	const { id, name } = guess;
	if (id === answer.id) return { id, name, km: 0, arrow: null, tone: 'correct' };
	const km = distanceKm(guess, answer);
	return {
		id,
		name,
		km: Math.round(km),
		arrow: directionArrow(guess, answer),
		tone: km < 500 ? 'close' : km < 2000 ? 'closer' : 'far'
	};
}

export type ClueFacts = {
	length_m: number | null;
	races: number;
	last_winner: string | null;
	opened: number | null;
	layout_year: number | null;
	first_race: string;
	country: string;
};

/** The clues in the order they unlock: one per wrong guess. The fifth is the photo. */
export function allClues(facts: ClueFacts): Clue[] {
	const races = `${facts.races} ${facts.races === 1 ? 'race' : 'races'}`;
	return [
		{
			label: 'Track length',
			value: facts.length_m ? `${(facts.length_m / 1000).toFixed(2)} km` : 'Not on record'
		},
		{
			label: 'Syndicate history',
			value: facts.last_winner ? `${races} here, last won by ${facts.last_winner}` : `${races} here`
		},
		facts.opened
			? { label: 'Circuit opened', value: String(facts.opened) }
			: facts.layout_year
				? { label: 'This version is from', value: String(facts.layout_year) }
				: { label: 'First Syndicate race', value: facts.first_race.slice(0, 4) },
		{ label: 'Country', value: facts.country }
	];
}

/** Wrong guesses needed before the photo shows. */
export const PHOTO_AFTER = 5;

/** The guesses that count: known circuits, no repeats, nothing after the answer or the limit. */
export function validGuesses(
	ids: readonly string[],
	answer: string,
	known: (id: string) => boolean
): string[] {
	const out: string[] = [];
	for (const id of ids) {
		if (out.length === MAX_GUESSES || out.at(-1) === answer) break;
		if (known(id) && !out.includes(id)) out.push(id);
	}
	return out;
}

/** Circuits matching every typed word in their name, other names or country, best first. */
export function searchCircuits(options: CircuitOption[], input: string, limit = 8) {
	const q = fold(input);
	if (!q) return [];
	const words = q.split(/\s+/);
	const scored: { o: CircuitOption; score: number }[] = [];
	for (const o of options) {
		const names = [o.name, ...o.aliases].map(fold);
		const text = [...names, fold(o.country)].join(' ');
		if (!words.every((w) => text.includes(w))) continue;
		const score = names.some((n) => n.startsWith(q)) ? 0 : names.some((n) => n.includes(q)) ? 1 : 2;
		scored.push({ o, score });
	}
	return scored
		.sort((a, b) => a.score - b.score || a.o.name.localeCompare(b.o.name))
		.slice(0, limit)
		.map((s) => s.o);
}

export const TONE_EMOJI: Record<Tone, string> = {
	far: '🟥',
	closer: '🟨',
	close: '🟩',
	correct: '🟪'
};

/** The spoiler-free result to paste into Discord. */
export function shareText(
	state: Pick<GameState, 'number' | 'guesses' | 'status' | 'reward'>,
	url: string
): string {
	const score = state.status === 'solved' ? state.guesses.length : 'DNF';
	const streak = state.reward?.streak ?? 0;
	return [
		`🏁 Track of the Day #${state.number} · ${score}/${MAX_GUESSES}`,
		...state.guesses.map((g) => `${TONE_EMOJI[g.tone]} ${g.arrow ?? '🏆'}`),
		...(streak > 1 ? [`🔥 ${streak}-day streak`] : []),
		url
	].join('\n');
}
