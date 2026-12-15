/**
 * Real-world circuit facts from Wikidata, the English Wikipedia and Wikimedia Commons.
 * Used by the circuit sync (scraper/circuits.ts) and by the admin page when a mod sets a
 * match by hand. Everything here is free to reuse with attribution: Wikidata is CC0,
 * Wikipedia text is CC BY-SA 4.0, and every Commons picture carries its own licence, which
 * is kept with it and shown next to it.
 */

// Wikimedia asks automated clients to name a contact; set WIKIMEDIA_CONTACT (a URL or an
// e-mail address) to add one. Without it, Wikimedia rate-limits sooner.
const contact = typeof process !== 'undefined' ? process.env.WIKIMEDIA_CONTACT?.trim() : undefined;
const USER_AGENT = `simracing-track-info/1.0 (circuit facts sync${contact ? `; ${contact}` : ''})`;
const TIMEOUT_MS = 20_000;
/** At most two requests a second, as Wikimedia's API etiquette asks. */
const MIN_GAP_MS = 500;

/** Wikidata's "motorsport racing track" (circuits, ovals, street circuits; not horse tracks). */
const MOTORSPORT_TRACK = 'Q2338524';
/** The types circuits are filed under most often, for the full-text search. */
const TRACK_TYPES = ['Q2338524', 'Q926439', 'Q1232319', 'Q94196270', 'Q1777138'];

export type CircuitFacts = {
	wikidata_id: string;
	label: string | null;
	wikipedia_url: string | null;
	summary: string | null;
	opened: number | null;
	latitude: number | null;
	longitude: number | null;
	location: string | null;
	country: string | null;
	website: string | null;
	image_url: string | null;
	image_page_url: string | null;
	image_credit: string | null;
	image_license: string | null;
};

// ---------------------------------------------------------------------------
// Pure helpers (tested)
// ---------------------------------------------------------------------------

/** Lower case, no accents, only letters and digits separated by single spaces. */
export function foldName(s: string): string {
	return s
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

/** Words that say nothing about which circuit it is, so a search never ends on one alone. */
const GENERIC = new Set(
	'international national circuit circuito circuit autodromo autodrom raceway speedway motorsport park track ring gp grand prix club street city oval short long full layout reverse rev no chicane chicanes vintage classic old new historic the de la di du of'.split(
		' '
	)
);

/**
 * Names to search for, most specific first: the full name, then with words dropped from the
 * end ("Autodrom Most No Chicane" → "Autodrom Most"), stopping before only generic words are
 * left. Shortened names are only tried when the track's country is known.
 */
export function nameVariants(name: string, countryKnown: boolean): string[] {
	const words = name
		.replace(/[_]+/g, ' ')
		.replace(/\b(19|20)\d{2}\b/g, ' ')
		.split(/\s+/)
		.filter(Boolean);
	// Mod authors put short tags in front ("Knr Silverstone", "RT Sebring").
	const bases = [words];
	if (words.length > 1 && foldName(words[0] ?? '').length <= 3) bases.push(words.slice(1));

	const variants: string[] = [];
	const add = (w: string[]) => {
		const v = w.join(' ');
		if (significantWords(v).length && !variants.includes(v)) variants.push(v);
	};
	for (const base of bases) add(base);
	if (!countryKnown) return variants;
	// With a tag in front, only the name without it is shortened ("Knr Silverstone GP" never
	// becomes "Knr").
	for (const base of bases.length > 1 ? bases.slice(1) : bases) {
		for (let n = base.length - 1; n >= 1; n--) {
			const head = base.slice(0, n);
			if (!significantWords(head.join(' ')).length) break;
			add(head);
		}
	}
	return variants;
}

/** The words of a name that say which circuit it is. */
export function significantWords(name: string): string[] {
	return foldName(name)
		.split(' ')
		.filter((w) => w.length >= 3 && !GENERIC.has(w) && !/^\d+$/.test(w));
}

/**
 * Whether a Wikidata item's names share a real word with what was searched, so a search for
 * "Sebring" can't settle on some other track that merely ranks first.
 */
export function namesMatch(searched: string, itemNames: string[]): boolean {
	const words = significantWords(searched);
	if (!words.length) return false;
	const tokens = new Set(itemNames.flatMap((n) => foldName(n).split(' ')));
	return words.some((w) => [...tokens].some((t) => t === w || (w.length >= 4 && t.startsWith(w))));
}

/** A Wikidata time value ("+1924-00-00T00:00:00Z") as a year, when it is precise to one. */
export function yearOf(time: string | undefined, precision?: number): number | null {
	if (!time || (precision !== undefined && precision < 9)) return null;
	const m = time.match(/^\+?(\d{4})-/);
	return m ? Number(m[1]) : null;
}

/**
 * What a mod pasted, as a Wikidata item id or an English Wikipedia article title.
 * Accepts "Q172851", a wikidata.org link, or an en.wikipedia.org article link.
 */
export function parseCircuitRef(input: string): { qid: string } | { wikipedia: string } | null {
	const s = input.trim();
	const bare = s.match(/^Q[1-9]\d*$/i);
	if (bare) return { qid: s.toUpperCase() };
	let url: URL;
	try {
		url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
	if (host === 'wikidata.org') {
		const id = url.pathname.match(/^\/(?:wiki|entity)\/(Q[1-9]\d*)$/i)?.[1];
		return id ? { qid: id.toUpperCase() } : null;
	}
	if (host === 'en.wikipedia.org' || host === 'en.m.wikipedia.org') {
		const raw = url.pathname.match(/^\/wiki\/(.+)$/)?.[1];
		if (!raw) return null;
		let title: string;
		try {
			title = decodeURIComponent(raw).replace(/_/g, ' ').trim();
		} catch {
			return null;
		}
		return title && !title.includes(':') ? { wikipedia: title } : null;
	}
	return null;
}

/** A racingcircuits.info page as a clean https link, or null when it isn't one. */
export function parseRacingCircuitsUrl(input: string): string | null {
	const s = input.trim();
	if (!s) return null;
	let url: URL;
	try {
		url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase();
	if (host !== 'racingcircuits.info' && host !== 'www.racingcircuits.info') return null;
	// Paths are percent-encoded by URL (lédenon → l%C3%A9denon); commas stay as they are.
	if (!/^\/[A-Za-z0-9/_.,%-]+$/.test(url.pathname) || url.pathname === '/') return null;
	return `https://www.racingcircuits.info${url.pathname}`;
}

/** Wikidata and the server configs name some countries differently. */
const COUNTRY_ALIASES: Record<string, string[]> = {
	'united kingdom': [
		'great britain',
		'britain',
		'uk',
		'england',
		'scotland',
		'wales',
		'northern ireland'
	],
	'united states': ['usa', 'u s a', 'us', 'united states of america', 'america'],
	'czech republic': ['czechia'],
	russia: ['russian federation'],
	netherlands: ['holland', 'the netherlands'],
	'south korea': ['korea', 'republic of korea'],
	uae: ['united arab emirates'],
	'united arab emirates': ['uae']
};

/** Whether a country written by a track author names the same country as Wikidata's. */
export function sameCountry(fromConfig: string, wikidataNames: string[]): boolean {
	const a = foldName(fromConfig);
	if (!a) return true;
	return wikidataNames.some((n) => {
		const b = foldName(n);
		return (
			a === b || (COUNTRY_ALIASES[b] ?? []).includes(a) || (COUNTRY_ALIASES[a] ?? []).includes(b)
		);
	});
}

/** Wikipedia's first paragraph, without the trailing pronunciation/coordinate clutter. */
export function cleanSummary(extract: string | undefined): string | null {
	const s = extract?.replace(/\s+/g, ' ').trim();
	return s ? s : null;
}

/** Commons credit lines arrive as HTML; keep the text only. */
export function plainText(html: string | undefined): string | null {
	if (!html) return null;
	const text = html
		.replace(/<[^>]*>/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&nbsp;/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return text ? text.slice(0, 200) : null;
}

/** An official website from Wikidata, only when it is a plain web link. */
export function safeWebsite(url: string | undefined): string | null {
	if (!url) return null;
	try {
		const u = new URL(url);
		return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
	} catch {
		return null;
	}
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

type Snak = { datavalue?: { value: unknown } };
type Claim = { mainsnak: Snak; rank: 'preferred' | 'normal' | 'deprecated' };
type Entity = {
	id: string;
	missing?: string;
	labels?: Record<string, { value: string }>;
	aliases?: Record<string, { value: string }[]>;
	claims?: Record<string, Claim[]>;
	sitelinks?: Record<string, { title: string }>;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let nextRequestAt = 0;

async function getJson<T>(url: string): Promise<T> {
	let last: unknown;
	for (let attempt = 1; attempt <= 4; attempt++) {
		const wait = nextRequestAt - Date.now();
		nextRequestAt = Math.max(Date.now(), nextRequestAt) + MIN_GAP_MS;
		if (wait > 0) await sleep(wait);
		let retryAfter = 0;
		try {
			const res = await fetch(url, {
				headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
			if (res.ok) return (await res.json()) as T;
			last = new Error(`GET ${url} -> ${res.status}`);
			if (res.status < 500 && res.status !== 429) break;
			// Rate limited: wait as long as asked (at most two minutes).
			retryAfter = Math.min(120, Number(res.headers.get('retry-after')) || 0) * 1000;
		} catch (err) {
			last = err;
		}
		const backoff = Math.max(retryAfter, 2000 * 2 ** attempt);
		nextRequestAt = Date.now() + backoff;
	}
	throw last instanceof Error ? last : new Error(String(last));
}

const api = (params: Record<string, string>) =>
	`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', ...params })}`;

/** The best claims of a property: preferred ones if there are any, never deprecated. */
function best(entity: Entity, property: string): unknown[] {
	const claims = (entity.claims?.[property] ?? []).filter((c) => c.rank !== 'deprecated');
	const preferred = claims.filter((c) => c.rank === 'preferred');
	return (preferred.length ? preferred : claims)
		.map((c) => c.mainsnak.datavalue?.value)
		.filter((v) => v !== undefined);
}

const itemId = (v: unknown) => (v as { id?: string } | undefined)?.id ?? null;

async function entities(ids: string[], props: string): Promise<Map<string, Entity>> {
	const out = new Map<string, Entity>();
	for (let i = 0; i < ids.length; i += 50) {
		const chunk = ids.slice(i, i + 50);
		const res = await getJson<{ entities: Record<string, Entity> }>(
			api({
				action: 'wbgetentities',
				ids: chunk.join('|'),
				props,
				languages: 'en',
				sitefilter: 'enwiki'
			})
		);
		for (const e of Object.values(res.entities)) if (!e.missing) out.set(e.id, e);
	}
	return out;
}

/** Which of these items are motorsport tracks (or a subclass of one). */
async function motorsportTracks(ids: string[]): Promise<Set<string>> {
	if (!ids.length) return new Set();
	const query = `SELECT ?x WHERE { VALUES ?x { ${ids.map((id) => `wd:${id}`).join(' ')} } ?x wdt:P31/wdt:P279* wd:${MOTORSPORT_TRACK} . }`;
	const res = await getJson<{ results: { bindings: { x: { value: string } }[] } }>(
		`https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`
	);
	return new Set(res.results.bindings.map((b) => b.x.value.split('/').pop()!));
}

/** The Wikidata item of an English Wikipedia article. */
export async function itemForArticle(title: string): Promise<string | null> {
	const res = await getJson<{ entities: Record<string, Entity> }>(
		api({ action: 'wbgetentities', sites: 'enwiki', titles: title, props: 'info', normalize: '1' })
	);
	const e = Object.values(res.entities)[0];
	return e && !e.missing && /^Q\d+$/.test(e.id) ? e.id : null;
}

/** Whether an item is a motorsport track; used to check what a mod pasted. */
export async function isMotorsportTrack(qid: string): Promise<boolean> {
	return (await motorsportTracks([qid])).has(qid);
}

/**
 * The circuit a track folder most likely shows, or null. Only items that are motorsport
 * tracks count, in the track's country when its config names one; of those, the first
 * search hit with an English Wikipedia article wins. Fictional and obscure tracks find
 * nothing, which is the point: a wrong circuit is worse than none.
 */
export async function findCircuit(name: string, country: string | null): Promise<string | null> {
	// Full-text search among track types finds "Albi" → "Circuit d'Albi"; the label search
	// is the fallback for items filed under rarer types.
	const text = await getJson<{ query?: { search?: { title: string }[] } }>(
		api({
			action: 'query',
			list: 'search',
			srsearch: `${name} haswbstatement:${TRACK_TYPES.map((t) => `P31=${t}`).join('|')}`,
			srlimit: '8'
		})
	);
	let ids = (text.query?.search ?? []).map((s) => s.title).filter((t) => /^Q\d+$/.test(t));
	if (!ids.length) {
		const search = await getJson<{ search: { id: string }[] }>(
			api({ action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '10' })
		);
		ids = search.search.map((s) => s.id);
	}
	if (!ids.length) return null;
	const tracks = await motorsportTracks(ids);
	const candidates = ids.filter((id) => tracks.has(id));
	if (!candidates.length) return null;

	const items = await entities(candidates, 'labels|aliases|claims|sitelinks');
	let countryNames = new Map<string, string[]>();
	if (country) {
		const countryIds = [
			...new Set(candidates.flatMap((id) => best(items.get(id) ?? { id }, 'P17').map(itemId)))
		].filter((x): x is string => !!x);
		const found = await entities(countryIds, 'labels|aliases');
		countryNames = new Map(
			[...found.values()].map((e) => [
				e.id,
				[e.labels?.en?.value ?? '', ...(e.aliases?.en ?? []).map((a) => a.value)]
			])
		);
	}

	const fits = candidates.filter((id) => {
		const item = items.get(id);
		if (!item?.sitelinks?.enwiki) return false;
		const names = [
			item.labels?.en?.value ?? '',
			item.sitelinks.enwiki.title,
			...(item.aliases?.en ?? []).map((a) => a.value)
		];
		if (!namesMatch(name, names)) return false;
		if (!country) return true;
		const countries = best(item, 'P17').map(itemId);
		// No country on the item: don't reject it for that.
		if (!countries.length) return true;
		return countries.some((c) => c && sameCountry(country, countryNames.get(c) ?? []));
	});
	return fits[0] ?? null;
}

/** Everything shown about a circuit, from its Wikidata item. */
export async function circuitFacts(qid: string): Promise<CircuitFacts | null> {
	const item = (await entities([qid], 'labels|claims|sitelinks')).get(qid);
	if (!item) return null;

	const placeIds = [...best(item, 'P131').slice(0, 1), ...best(item, 'P17').slice(0, 1)]
		.map(itemId)
		.filter((x): x is string => !!x);
	const places = await entities(placeIds, 'labels');
	const labelOf = (v: unknown) => places.get(itemId(v) ?? '')?.labels?.en?.value ?? null;

	const time = (best(item, 'P1619')[0] ?? best(item, 'P571')[0]) as
		{ time: string; precision: number } | undefined;
	const coords = best(item, 'P625')[0] as { latitude: number; longitude: number } | undefined;
	const title = item.sitelinks?.enwiki?.title ?? null;

	const facts: CircuitFacts = {
		wikidata_id: qid,
		// The Wikipedia article title is the better-kept name (Wikidata labels have typos).
		label: title ?? item.labels?.en?.value ?? null,
		wikipedia_url: title
			? `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
			: null,
		summary: null,
		opened: yearOf(time?.time, time?.precision),
		latitude: coords?.latitude ?? null,
		longitude: coords?.longitude ?? null,
		location: labelOf(best(item, 'P131')[0]),
		country: labelOf(best(item, 'P17')[0]),
		website: safeWebsite(best(item, 'P856')[0] as string | undefined),
		image_url: null,
		image_page_url: null,
		image_credit: null,
		image_license: null
	};

	if (title) {
		const summary = await getJson<{ type?: string; extract?: string }>(
			`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`
		).catch(() => null);
		if (summary && summary.type !== 'disambiguation') facts.summary = cleanSummary(summary.extract);
	}

	const file = best(item, 'P18')[0] as string | undefined;
	if (file) {
		type ImageInfo = {
			thumburl?: string;
			descriptionurl?: string;
			extmetadata?: Record<string, { value: string }>;
		};
		const res = await getJson<{ query?: { pages?: Record<string, { imageinfo?: ImageInfo[] }> } }>(
			`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
				action: 'query',
				titles: `File:${file}`,
				prop: 'imageinfo',
				iiprop: 'url|extmetadata',
				iiurlwidth: '1280',
				format: 'json'
			})}`
		).catch(() => null);
		const info = Object.values(res?.query?.pages ?? {})[0]?.imageinfo?.[0];
		const license = plainText(info?.extmetadata?.LicenseShortName?.value);
		// Only pictures whose licence is known, so the credit next to them is right.
		const thumb = info?.thumburl?.replace(/\?.*$/, '');
		if (
			thumb &&
			/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(thumb) &&
			info?.descriptionurl?.startsWith('https://commons.wikimedia.org/') &&
			license
		) {
			facts.image_url = thumb;
			facts.image_page_url = info.descriptionurl;
			facts.image_credit = plainText(info.extmetadata?.Artist?.value);
			facts.image_license = license;
		}
	}
	return facts;
}
