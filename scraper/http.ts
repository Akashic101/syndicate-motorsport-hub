import { MAX_TEXT_BYTES } from './limits.ts';

const USER_AGENT = 'simracing-results-scraper/1.0';
const TIMEOUT_MS = 60_000;

export class HttpError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

/** A response bigger than the caller allows. Not retried: the next attempt would be as big. */
export class BodyTooLargeError extends Error {
	constructor(
		message: string,
		readonly maxBytes: number
	) {
		super(message);
	}
}

/**
 * Reads a response body, but at most `maxBytes`: a larger Content-Length is refused before
 * reading, and a body without one (or with a wrong one) is cancelled once it passes the cap.
 */
export async function readBodyCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
	const declared = res.headers.get('content-length');
	if (declared !== null && /^\d+$/.test(declared.trim()) && Number(declared) > maxBytes) {
		await res.body?.cancel().catch(() => {});
		throw new BodyTooLargeError(
			`response of ${declared} bytes is over the ${maxBytes} byte limit`,
			maxBytes
		);
	}
	if (!res.body) return new Uint8Array(0);
	const reader: ReadableStreamDefaultReader<Uint8Array> = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = (await reader.read()) as
			{ done: true; value?: undefined } | { done: false; value: Uint8Array };
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			await reader.cancel().catch(() => {});
			throw new BodyTooLargeError(`response is over the ${maxBytes} byte limit`, maxBytes);
		}
		chunks.push(value);
	}
	const out = new Uint8Array(total);
	let offset = 0;
	for (const c of chunks) {
		out.set(c, offset);
		offset += c.byteLength;
	}
	return out;
}

/**
 * Like Bun's res.text(), but at most `maxBytes`: UTF-8, and a BOM is kept (Bun keeps it), so
 * the text and with it a result file's content_hash stay what earlier imports stored.
 */
export async function readTextCapped(res: Response, maxBytes = MAX_TEXT_BYTES): Promise<string> {
	return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await readBodyCapped(res, maxBytes));
}

async function sleep(ms: number) {
	await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * GET with a timeout and up to three attempts on network errors and 5xx responses. The body
 * is read up to `maxBytes`; a bigger one fails without retrying.
 */
export async function fetchText(
	url: string,
	attempts = 3,
	maxBytes = MAX_TEXT_BYTES
): Promise<string> {
	let lastError: unknown;
	for (let attempt = 1; attempt <= attempts; attempt++) {
		try {
			const res = await fetch(url, {
				headers: { 'user-agent': USER_AGENT },
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
			if (res.ok) return await readTextCapped(res, maxBytes);
			await res.body?.cancel().catch(() => {});
			const err = new HttpError(`GET ${url} -> ${res.status}`, res.status);
			if (res.status < 500) throw err;
			lastError = err;
		} catch (err) {
			if (err instanceof HttpError && err.status < 500) throw err;
			if (err instanceof BodyTooLargeError) throw err;
			lastError = err;
		}
		if (attempt < attempts) await sleep(1000 * 2 ** attempt);
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

const DOWNLOAD_RE = /href="\/results\/download\/([^"/?#]+)\.json"/g;
/** What a result file name may look like once decoded, e.g. 2026_12_8_22_21_PRACTICE-time-attack. */
const SAFE_FILE_NAME_RE = /^[\w.-]+$/;
const MAX_FILE_NAME_LENGTH = 200;
const TITLE_RE = /<title>\s*Results\s*\/\s*([^<|]+?)\s*(?:\||<)/;

export interface ResultsPage {
	files: string[];
	title: string | null;
}

/**
 * Whether a (decoded) file name from a server is safe to use in a path: letters, digits,
 * "_", "." and "-" only, and not just dots. "%2F..%2F" decodes to "/../" and is refused.
 */
export function isSafeFileName(name: string): boolean {
	return (
		name.length > 0 &&
		name.length <= MAX_FILE_NAME_LENGTH &&
		SAFE_FILE_NAME_RE.test(name) &&
		!/^\.+$/.test(name)
	);
}

/** Decoded file names linked from a results list page; unsafe or undecodable ones are dropped. */
export function parseResultFiles(html: string): string[] {
	const files = new Set<string>();
	for (const m of html.matchAll(DOWNLOAD_RE)) {
		let name: string;
		try {
			name = decodeURIComponent(m[1]!);
		} catch {
			continue; // malformed %-escape
		}
		if (isSafeFileName(name)) files.add(name);
		else console.warn(`Skipped result file with an unsafe name: ${JSON.stringify(name)}`);
	}
	return [...files];
}

export function parseResultsTitle(html: string): string | null {
	return TITLE_RE.exec(html)?.[1]?.trim() ?? null;
}

/** Reads one page of a server's results list. A page past the end lists no files. */
export async function fetchResultsPage(baseUrl: string, page: number): Promise<ResultsPage> {
	const html = await fetchText(`${baseUrl}/results?page=${page}`);
	return { files: parseResultFiles(html), title: parseResultsTitle(html) };
}

export function resultFileUrl(baseUrl: string, fileName: string): string {
	return `${baseUrl}/results/download/${encodeURIComponent(fileName)}.json`;
}
