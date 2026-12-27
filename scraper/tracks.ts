/**
 * Infers a readable circuit name, the year (or decade) a track represents and its layout
 * from Assetto Corsa folder names, e.g.
 *
 *   albi1967                      -> Albi, 1967
 *   ks_monza66 / wsc              -> Monza, 1966, WSC
 *   nurburgring1967 / sudschleife -> Nürburgring, 1967, Südschleife
 *   spielberg_hist / 1974         -> Spielberg, 1974
 *   zeltweg60s                    -> Zeltweg, 1960s
 *   ks_red_bull_ring / layout_gp_NODRS -> Red Bull Ring, GP No DRS
 *
 * The result is a best guess; rows can be corrected by hand in public.track_info.
 */

import { own } from './own.ts';

export interface TrackInfo {
	name: string;
	/** Year the track represents, or the first year of the decade when `decade` is set. */
	year: number | null;
	decade: boolean;
	/** Readable layout, null for the default layout. */
	layout: string | null;
}

/** Modder / pack prefixes in front of the circuit name. */
const PREFIXES = new Set([
	'aa',
	'ablz',
	'accakuts',
	'acf',
	'acme',
	'actk',
	'acu',
	'asr',
	'asrl',
	'bcrc',
	'btbfin',
	'f1pjv',
	'fln',
	'fn',
	'g333',
	'gb',
	'ghoults',
	'jr',
	'js',
	'ks',
	'lilski',
	'mixx',
	'orr',
	'rj',
	'rmi',
	'rt',
	'simtraxx',
	't21',
	't78',
	'td',
	'ted',
	'tmm',
	'vhe',
	'zw'
]);

/** Tags for mod versions or conversions, not part of the circuit name. */
const NAME_NOISE = new Set([
	'osrw',
	'syn',
	'reworked',
	'final',
	'updated',
	'f3ct',
	'gat',
	'nrms',
	'thr',
	'hist',
	'v2',
	'nwc',
	'gtr2',
	'pits'
]);

/** Tags in layout folder names that say nothing about the layout. */
const LAYOUT_NOISE = new Set([
	'layout',
	'osrw',
	'syn',
	'syndicate',
	'fix',
	'thr',
	'pitboxes',
	'pits',
	'morepits',
	'reskin',
	'skin',
	'final'
]);

/** Circuit names that can't be derived by splitting the folder name. Keys are the cleaned name. */
const NAME_OVERRIDES: Record<string, string> = {
	'4thgpmexico': 'Mexico City',
	'6thgpmexico': 'Mexico City',
	'autodrome_de_linas-montlhery': 'Linas-Montlhéry',
	angleseynew: 'Anglesey',
	croixenternois: 'Croix-en-Ternois',
	crystalpalace: 'Crystal Palace',
	doningtonpark: 'Donington Park',
	fuji: 'Fuji Speedway',
	fujispeedway: 'Fuji Speedway',
	ims: 'Indianapolis',
	indy: 'Indianapolis',
	lemans: 'Le Mans',
	montjuich: 'Montjuïc',
	'mt-tremblant': 'Mont-Tremblant',
	nepliget: 'Népliget',
	nordschleife: 'Nürburgring Nordschleife',
	nurburgring: 'Nürburgring',
	princegeorge: 'Prince George',
	royhesketh: 'Roy Hesketh',
	spa: 'Spa-Francorchamps',
	targaflorio: 'Targa Florio',
	watkins: 'Watkins Glen'
};

/** Layout words that need more than capitalisation. */
const LAYOUT_WORDS: Record<string, string> = {
	fullcircuit: 'Full Circuit',
	indy500: 'Indy 500',
	indygp: 'Indy GP',
	indygt: 'Indy GT',
	int: 'International',
	nat: 'National',
	nochicane: 'No Chicane',
	nodrs: 'No DRS',
	sudschleife: 'Südschleife'
};

const ACRONYMS = new Set([
	'bpr',
	'ddt',
	'drs',
	'dtm',
	'f1',
	'f3',
	'gp',
	'gt',
	'ims',
	'lg',
	'mp',
	'nascar',
	'owc',
	'rc',
	'rs',
	'sc',
	'usa',
	'vir',
	'wsc',
	'wtcc'
]);
const PARTICLES = new Set([
	'de',
	'du',
	'des',
	'la',
	'le',
	'di',
	'del',
	'da',
	'van',
	'von',
	'of',
	'the',
	'and'
]);

const FULL_YEAR = /^(18[9]\d|19\d\d|20[0-3]\d)$/;

function fromTwoDigits(n: number): number {
	return n >= 30 ? 1900 + n : 2000 + n;
}

interface YearMatch {
	year: number;
	decade: boolean;
	/** What is left of the token, e.g. "albi" for "albi1967". */
	rest: string;
}

/**
 * Finds a year in one token. `allowShort` also accepts two-digit years glued to a word
 * ("fuji68", "67sachsenring"); layouts only use four-digit years and decades.
 */
function yearIn(token: string, allowShort: boolean): YearMatch | null {
	let m: RegExpExecArray | null;
	if ((m = /^(\d{2})(\d{2})s$/.exec(token)) && FULL_YEAR.test(m[1]! + m[2]!)) {
		return { year: Number(m[1]! + m[2]!), decade: true, rest: '' };
	}
	if ((m = /^(\d{2})s$/.exec(token))) return { year: 1900 + Number(m[1]), decade: true, rest: '' };
	if (FULL_YEAR.test(token)) return { year: Number(token), decade: false, rest: '' };
	if ((m = /^([a-z][a-z-]*?)(\d{4})$/.exec(token)) && FULL_YEAR.test(m[2]!)) {
		return { year: Number(m[2]), decade: false, rest: m[1]! };
	}
	if ((m = /^([a-z][a-z-]*?)(\d{2})s$/.exec(token))) {
		return { year: 1900 + Number(m[2]), decade: true, rest: m[1]! };
	}
	if (!allowShort) return null;
	if ((m = /^(\d*[a-z][a-z-]*?)(\d{2})$/.exec(token))) {
		return { year: fromTwoDigits(Number(m[2])), decade: false, rest: m[1]! };
	}
	if ((m = /^(\d{2})([a-z][a-z-]+)$/.exec(token))) {
		return { year: fromTwoDigits(Number(m[1])), decade: false, rest: m[2]! };
	}
	return null;
}

function capitalise(word: string, first: boolean): string {
	if (word === '') return word;
	if (!first && PARTICLES.has(word)) return word;
	if (ACRONYMS.has(word)) return word.toUpperCase();
	if (/^\d+km$/.test(word)) return word.replace('km', ' km');
	if (/^\d+[a-z]+$/.test(word)) return word; // 24h
	if (/^[a-z]{1,4}\d+[a-z]*$/.test(word)) return word.toUpperCase(); // dtm21, pp100ahc
	return word
		.split('-')
		.map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
		.join('-');
}

function titleCase(words: string[]): string {
	return words.map((w, i) => capitalise(w, i === 0)).join(' ');
}

interface NameResult {
	name: string;
	year: YearMatch | null;
	/** Lower-case words of the circuit, used to strip them from layout names. */
	words: string[];
}

function parseName(trackName: string): NameResult {
	let tokens = trackName
		.toLowerCase()
		.split(/[_\s]+/)
		.filter(Boolean);
	if (tokens.length > 1 && PREFIXES.has(tokens[0]!)) tokens = tokens.slice(1);

	let year: YearMatch | null = null;
	const kept: string[] = [];
	for (const [i, token] of tokens.entries()) {
		const next = tokens[i + 1];
		if (/^v?\d+\.\d+$/.test(token)) continue; // version numbers
		if (/^\d+$/.test(token) && next !== undefined && /^pit/.test(next)) continue; // "16_pits"
		const prev = tokens[i - 1];
		const isLast = i === tokens.length - 1;
		if (/^\d{2}$/.test(token)) {
			// A lone two-digit number is a year only at the end and not as in "round_08".
			if (!year && isLast && prev !== 'round') {
				year = { year: fromTwoDigits(Number(token)), decade: false, rest: '' };
				continue;
			}
			kept.push(token);
			continue;
		}
		const y: YearMatch | null = year ? null : yearIn(token, true);
		if (y) {
			year = y;
			if (y.rest && !NAME_NOISE.has(y.rest)) kept.push(y.rest);
			continue;
		}
		if (NAME_NOISE.has(token)) continue;
		kept.push(token);
	}

	const key = kept.join('_');
	const name = own(NAME_OVERRIDES, key) ?? titleCase(kept);
	const words = new Set<string>();
	for (const w of [...kept, ...name.toLowerCase().split(/[\s]+/)]) {
		words.add(w);
		w.split('-').forEach((p) => p && words.add(p));
	}
	words.add(kept.join(''));
	return { name, year, words: [...words].filter(Boolean) };
}

interface LayoutResult {
	layout: string | null;
	year: YearMatch | null;
}

function parseLayout(config: string, nameWords: string[]): LayoutResult {
	const raw = config
		.toLowerCase()
		.split(/[_\s-]+/)
		.filter(Boolean);
	let year: YearMatch | null = null;
	let tokens: string[] = [];
	for (const token of raw) {
		const y: YearMatch | null = year ? null : yearIn(token, false);
		if (y) {
			year = y;
			if (y.rest) tokens.push(y.rest);
			continue;
		}
		if (LAYOUT_NOISE.has(token) || token.startsWith('osrw') || /^lm\d+$/.test(token)) continue;
		if (/^\d+pit/.test(token)) continue;
		if (/^\d+$/.test(token) && Number(token) >= 20) continue; // pit-box counts like 28, 108
		tokens.push(token);
	}

	// Drop the circuit name when the layout starts with it ("imola_osrw", "charade2023_4km").
	while (tokens.length > 0 && nameWords.includes(tokens[0]!)) tokens = tokens.slice(1);
	if (tokens.length > 0) {
		const first = tokens[0]!;
		const prefix = own(LAYOUT_WORDS, first)
			? undefined
			: nameWords
					.filter((w) => w.length >= 4 && first.startsWith(w) && first.length > w.length)
					.sort((a, b) => b.length - a.length)[0];
		if (prefix) tokens[0] = first.slice(prefix.length); // suzukagp -> gp
	}
	tokens = tokens.filter(Boolean);

	const layout = tokens
		.map((t, i) => own(LAYOUT_WORDS, t) ?? capitalise(t, i === 0))
		.join(' ')
		.trim();
	return { layout: layout || null, year };
}

export function inferTrack(trackName: string, trackConfig = ''): TrackInfo {
	const name = parseName(trackName);
	const layout = parseLayout(trackConfig, name.words);
	// A year in the layout is more specific ("jarama_2009" with layout "1995_bpr").
	const year = layout.year ?? name.year;
	return {
		name: name.name || trackName,
		year: year?.year ?? null,
		decade: year?.decade ?? false,
		layout: layout.layout
	};
}
