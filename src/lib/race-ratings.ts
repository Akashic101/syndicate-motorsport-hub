/** Race ratings: what drivers rate after a race, the averages, and checking the form. */

export const CRITERIA = [
	{
		key: 'car_fun',
		label: 'Car enjoyment',
		question: 'How much did you enjoy the car?'
	},
	{
		key: 'car_quality',
		label: 'Car quality',
		question:
			'How would you rate the quality of the car? Think about the physics, sound, handling and so on. Was it a well made mod?'
	},
	{
		key: 'track_fun',
		label: 'Track enjoyment',
		question: 'How much did you enjoy the track?'
	},
	{
		key: 'track_quality',
		label: 'Track quality',
		question:
			'How would you rate the quality of the track? Was the mod good quality? Think about kerbs, track limits and so on.'
	},
	{
		key: 'clean_racing',
		label: 'Clean racing',
		question: 'How clean was the racing?'
	}
] as const;

export type Criterion = (typeof CRITERIA)[number]['key'];
export type Scores = Record<Criterion, number>;

export const COMMENT_MAX = 1000;

export interface PublicRating extends Scores {
	public: boolean;
	driver_guid: string | null;
	driver_name: string | null;
	car_model: string | null;
	comment: string | null;
	/** Only for public ratings: a private rating's time could tell who gave it. */
	updated_at: string | null;
}

export interface Summary {
	count: number;
	averages: Scores;
	overall: number;
	/** Car scores per car (public ratings only: private ones don't say which car). */
	cars: { car_model: string; count: number; car_fun: number; car_quality: number }[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0);

export function summarize(ratings: PublicRating[]): Summary | null {
	if (!ratings.length) return null;
	const averages = Object.fromEntries(
		CRITERIA.map((c) => [c.key, round1(mean(ratings.map((r) => r[c.key])))])
	) as Scores;

	const byCar = new Map<string, PublicRating[]>();
	for (const r of ratings)
		if (r.car_model) byCar.set(r.car_model, [...(byCar.get(r.car_model) ?? []), r]);

	return {
		count: ratings.length,
		averages,
		overall: round1(mean(CRITERIA.map((c) => averages[c.key]))),
		cars: [...byCar]
			.map(([car_model, rs]) => ({
				car_model,
				count: rs.length,
				car_fun: round1(mean(rs.map((r) => r.car_fun))),
				car_quality: round1(mean(rs.map((r) => r.car_quality)))
			}))
			.sort((a, b) => b.count - a.count || a.car_model.localeCompare(b.car_model))
	};
}

export interface RatingInput extends Scores {
	car_model: string;
	comment: string | null;
	public: boolean;
}

export type ParsedRating =
	| { ok: true; value: RatingInput }
	| { ok: false; errors: Partial<Record<keyof RatingInput, string>> };

/** Checks the rating form; `cars` are the cars this driver drove in the race. */
export function parseRatingForm(form: FormData, cars: readonly string[]): ParsedRating {
	const errors: Partial<Record<keyof RatingInput, string>> = {};
	const get = (name: string) => {
		const v = form.get(name);
		return typeof v === 'string' ? v.trim() : '';
	};

	const car_model = get('car_model');
	if (!cars.includes(car_model)) errors.car_model = 'Pick the car you drove.';

	const scores = {} as Scores;
	for (const c of CRITERIA) {
		const n = Number(get(c.key));
		if (!Number.isInteger(n) || n < 1 || n > 10) errors[c.key] = 'Pick a score from 1 to 10.';
		else scores[c.key] = n;
	}

	const comment = get('comment').replace(/\r\n/g, '\n') || null;
	if (comment && comment.length > COMMENT_MAX)
		errors.comment = `Keep it to ${COMMENT_MAX} characters.`;

	if (Object.keys(errors).length) return { ok: false, errors };
	return {
		ok: true,
		value: { ...scores, car_model, comment, public: form.get('public') === 'on' }
	};
}

/** What the session page's rating box shows the visitor. */
export type MyRatingState =
	| { state: 'signed-out' }
	| { state: 'no-steam' }
	| { state: 'not-raced' }
	| {
			state: 'can-rate';
			cars: string[];
			rating: (RatingInput & { updated_at: string }) | null;
	  };
