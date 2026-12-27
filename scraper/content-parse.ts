/**
 * Parsing for the servers' content pages (/cars, /tracks) and the ui_car.json /
 * ui_track.json files that come with every car and track layout.
 *
 * Mod authors write these files by hand, so everything here is lenient: broken JSON is
 * repaired where possible, and numbers are pulled out of strings like "4.182m" or "160bhp".
 */
import { httpUrl } from '../src/lib/safe-url.ts';
import { MAX_LIST_PAGE } from './limits.ts';

export interface CarListEntry {
	model: string;
	name: string;
	isMod: boolean;
	downloadUrl: string | null;
	previewPath: string | null; // e.g. /content/cars/abarth500/skins/x/preview.jpg
	tags: string[];
}

export interface TrackListEntry {
	track: string; // folder name, decoded
	title: string;
	isMod: boolean;
	downloadUrl: string | null;
	layouts: string[]; // '' for a track without layouts
}

const decodeEntities = (s: string) =>
	s
		.replace(/&#43;/g, '+')
		.replace(/&#39;/g, "'")
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&nbsp;/g, ' ')
		.replace(/&#(\d+);/g, (m, n: string) => codePoint(Number(n)) ?? m)
		.replace(/&amp;/g, '&');

/** The character for a numeric entity, or null when it is out of range (fromCodePoint throws). */
export function codePoint(n: number): string | null {
	return Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : null;
}

/** A download link from a list page: only absolute http(s) links are kept. */
function downloadUrl(block: string, cls: 'download-car' | 'download-track'): string | null {
	const href = new RegExp(`class="${cls}"[^>]*href="([^"]+)"`).exec(block)?.[1];
	return href ? httpUrl(decodeEntities(href)) : null;
}

export function safeDecodeURIComponent(s: string): string {
	try {
		return decodeURIComponent(s);
	} catch {
		return s;
	}
}

/** Highest ?page=N linked from a list page (pages are 0-based), at most MAX_LIST_PAGE. */
export function lastPage(html: string): number {
	let last = 0;
	for (const m of html.matchAll(/\?page=(\d+)/g)) last = Math.max(last, Number(m[1]));
	return Math.min(last, MAX_LIST_PAGE);
}

export function parseCarList(html: string): CarListEntry[] {
	return html
		.split('<div class="car-wrapper">')
		.slice(1)
		.flatMap((block) => {
			const model = /href="\/car\/([^"]+)"/.exec(block)?.[1];
			const name = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block)?.[1];
			if (!model || !name) return [];
			const tags = [...block.matchAll(/q=%2Btags:%22[^"]*"\s*>([^<]+)<\/a>/g)].map((m) =>
				decodeEntities(m[1]!.trim())
			);
			return [
				{
					model: safeDecodeURIComponent(model),
					name: decodeEntities(name.trim()),
					isMod: !/bg-default-content/.test(block),
					downloadUrl: downloadUrl(block, 'download-car'),
					previewPath:
						/<img[^>]*class="[^"]*car-image[^"]*"[^>]*src="([^"]+)"/.exec(block)?.[1] ?? null,
					tags
				}
			];
		});
}

export function parseTrackList(html: string): TrackListEntry[] {
	return html
		.split('<div class="track-wrapper">')
		.slice(1)
		.flatMap((block) => {
			const track = /href="\/track\/([^"]+)"/.exec(block)?.[1];
			const title = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block)?.[1];
			if (!track || !title) return [];
			const small = /<small>([\s\S]*?)<\/small>/.exec(block)?.[1];
			const layouts = small
				? decodeEntities(small)
						.split(',')
						.map((l) => l.trim())
						.map((l) => (l === '<default>' ? '' : l))
				: [''];
			return [
				{
					track: safeDecodeURIComponent(track),
					title: decodeEntities(title.trim()),
					isMod: !/bg-default-content/.test(block),
					downloadUrl: downloadUrl(block, 'download-track'),
					layouts: [...new Set(layouts)]
				}
			];
		});
}

/** Skin folder names linked on a car's detail page, in page order. */
export function parseSkins(html: string, model: string): string[] {
	const escaped = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const re = new RegExp(`/content/cars/${escaped}/skins/([^/"]+)/preview\\.jpg`, 'g');
	return [...new Set([...html.matchAll(re)].map((m) => safeDecodeURIComponent(m[1]!)))];
}

/**
 * JSON.parse that survives what hand-written ui_*.json files contain: a BOM, raw line
 * breaks and tabs inside strings, trailing commas and stray control characters.
 * Returns null when the text is still not valid JSON (or literally "null").
 */
export function lenientJson(text: string): Record<string, unknown> | null {
	const attempts = [
		(s: string) => s,
		(s: string) =>
			s
				// Raw newlines/tabs inside strings -> spaces. Outside strings they are whitespace anyway.
				.replace(/[\r\n\t]+/g, ' ')
				// eslint-disable-next-line no-control-regex
				.replace(/[\u0000-\u001f]/g, '')
				.replace(/,\s*([}\]])/g, '$1')
	];
	const clean = text.replace(/^\uFEFF/, '').trim();
	for (const fix of attempts) {
		try {
			const value: unknown = JSON.parse(fix(clean));
			return value && typeof value === 'object' && !Array.isArray(value)
				? (value as Record<string, unknown>)
				: null;
		} catch {
			// try the next repair
		}
	}
	return null;
}

const str = (v: unknown): string | null => {
	if (typeof v === 'number') return String(v);
	if (typeof v !== 'string') return null;
	const t = v.trim();
	return t ? t : null;
};

/** ui_*.json descriptions contain HTML: keep line breaks, drop tags and entities. */
export function plainText(v: unknown): string | null {
	const s = str(v);
	if (!s) return null;
	const text = decodeEntities(
		s
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/p>/gi, '\n\n')
			.replace(/<[^>]+>/g, '')
	)
		.replace(/[ \t]+/g, ' ')
		.replace(/ *\n */g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return text || null;
}

/** First number in a string, accepting "," as decimal separator. */
export function firstNumber(v: unknown): number | null {
	if (typeof v === 'number') return Number.isFinite(v) ? v : null;
	const s = str(v);
	if (!s) return null;
	const m = /-?\d+(?:[.,]\d+)?/.exec(s);
	return m ? Number(m[0].replace(',', '.')) : null;
}

/**
 * Track length in metres from strings such as "4529 m", "4.182m", "3,6km", "6.299 Km",
 * "2.176 miles" or "25809". A small number with a decimal point and unit "m" is a
 * thousands separator ("4.182m" is 4182 m), since no circuit is 4 metres long.
 */
export function parseLength(v: unknown): number | null {
	const s = str(v)?.toLowerCase();
	if (!s) return null;
	const m = /(\d+(?:[.,]\d+)?)\s*(km|kilomet\w*|mi\b|miles?|m\b|met\w*)?/.exec(s);
	if (!m) return null;
	const value = Number(m[1]!.replace(',', '.'));
	const unit = m[2] ?? '';
	let metres: number;
	if (unit.startsWith('k')) metres = value * 1000;
	else if (unit.startsWith('mi')) metres = value * 1609.344;
	else metres = value < 100 ? value * 1000 : value;
	const rounded = Math.round(metres);
	return rounded >= 100 && rounded <= 100_000 ? rounded : null;
}

function year(v: unknown): number | null {
	const n = firstNumber(v);
	return n !== null && Number.isInteger(n) && n >= 1890 && n <= 2100 ? n : null;
}

function int(v: unknown, min: number, max: number): number | null {
	const n = firstNumber(v);
	return n !== null && n >= min && n <= max ? Math.round(n) : null;
}

function tagList(v: unknown): string[] {
	if (!Array.isArray(v)) return [];
	return [...new Set(v.map(str).filter((t): t is string => t !== null))];
}

/** "Racing", "race car" -> "race"; "Street" -> "street". */
function normalizeClass(v: unknown): string | null {
	const c = str(v)?.toLowerCase().replace(/\s+/g, ' ');
	if (!c) return null;
	if (/^(racing|race ?car|racecar)$/.test(c)) return 'race';
	return c;
}

/** "Anti-clockwise", "counterclockwise", "CCW" -> "anticlockwise". */
function normalizeRun(v: unknown): string | null {
	const r = str(v)
		?.toLowerCase()
		.replace(/[\s_-]+/g, '');
	if (!r) return null;
	if (/^(anticlockwise|counterclockwise|ccw)$/.test(r)) return 'anticlockwise';
	if (/^(clockwise|cw)$/.test(r)) return 'clockwise';
	return str(v)!.toLowerCase();
}

export interface CarInfo {
	brand: string | null;
	class: string | null;
	country: string | null;
	year: number | null;
	author: string | null;
	description: string | null;
	tags: string[];
	bhp: number | null;
	torqueNm: number | null;
	weightKg: number | null;
	topSpeedKmh: number | null;
	accelerationS: number | null;
	pwRatio: number | null;
	specs: Record<string, unknown> | null;
	name: string | null;
}

export function parseCarJson(j: Record<string, unknown> | null): CarInfo {
	const specs =
		j?.specs && typeof j.specs === 'object' && !Array.isArray(j.specs)
			? (j.specs as Record<string, unknown>)
			: null;
	const accel = firstNumber(specs?.acceleration);
	const pw = firstNumber(specs?.pwratio);
	return {
		name: str(j?.name),
		brand: str(j?.brand),
		class: normalizeClass(j?.class),
		country: str(j?.country),
		year: year(j?.year),
		author: str(j?.author),
		description: plainText(j?.description),
		tags: tagList(j?.tags),
		bhp: int(specs?.bhp, 1, 5000),
		torqueNm: int(specs?.torque, 1, 10000),
		weightKg: int(specs?.weight, 100, 20000),
		topSpeedKmh: int(specs?.topspeed, 10, 600),
		accelerationS: accel !== null && accel > 0 && accel < 60 ? accel : null,
		pwRatio: pw !== null && pw > 0 && pw < 100 ? pw : null,
		specs
	};
}

export interface TrackInfoJson {
	name: string | null;
	country: string | null;
	city: string | null;
	description: string | null;
	tags: string[];
	lengthM: number | null;
	width: string | null;
	pitboxes: number | null;
	run: string | null;
	year: number | null;
	author: string | null;
}

export function parseTrackJson(j: Record<string, unknown> | null): TrackInfoJson {
	return {
		name: str(j?.name),
		country: str(j?.country),
		city: str(j?.city),
		description: plainText(j?.description),
		tags: tagList(j?.tags),
		lengthM: parseLength(j?.length),
		width: /\d/.test(str(j?.width) ?? '') ? str(j?.width) : null,
		pitboxes: int(j?.pitboxes, 1, 1000),
		run: normalizeRun(j?.run),
		year: year(j?.year),
		author: str(j?.author)
	};
}

// A Map, not an object: tags are written by mod authors ("constructor", "__proto__" …).
const DRIVETRAINS = new Map<string, 'RWD' | 'FWD' | 'AWD'>([
	['rwd', 'RWD'],
	['fwd', 'FWD'],
	['awd', 'AWD'],
	['4wd', 'AWD']
]);
const TRANSMISSIONS = ['sequential', 'semiautomatic', 'automatic', 'manual', 'h-shifter'];

/** Drivetrain, gearbox and series ("#GTC60") from a car's tags. */
export function classifyTags(tags: string[]): {
	drivetrain: 'RWD' | 'FWD' | 'AWD' | null;
	transmission: string | null;
	series: string[];
} {
	const lower = tags.map((t) => t.toLowerCase());
	return {
		drivetrain: lower.map((t) => DRIVETRAINS.get(t)).find(Boolean) ?? null,
		transmission: TRANSMISSIONS.find((t) => lower.includes(t)) ?? null,
		series: tags.filter((t) => t.startsWith('#') && t.length > 1)
	};
}
