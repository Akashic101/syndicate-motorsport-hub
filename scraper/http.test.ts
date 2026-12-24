import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	BodyTooLargeError,
	fetchResultsPage,
	fetchText,
	HttpError,
	isSafeFileName,
	parseResultFiles,
	parseResultsTitle,
	readBodyCapped,
	readTextCapped,
	resultFileUrl
} from './http.ts';
import { MAX_TEXT_BYTES } from './limits.ts';

const bytes = (s: string) => new TextEncoder().encode(s);

/** A Response whose body is served chunk by chunk; `pulled()` counts the chunks read. */
function streamed(chunks: Uint8Array[] | (() => Uint8Array), headers: Record<string, string> = {}) {
	let pulls = 0;
	const cancel = vi.fn();
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			if (typeof chunks === 'function') {
				pulls++;
				controller.enqueue(chunks());
			} else if (pulls < chunks.length) controller.enqueue(chunks[pulls++]!);
			else controller.close();
		},
		cancel
	});
	return { res: new Response(body, { headers }), cancel, pulled: () => pulls };
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('readBodyCapped', () => {
	it('returns the whole body when it fits', async () => {
		const { res } = streamed([bytes('hello '), bytes('world')]);
		expect(new TextDecoder().decode(await readBodyCapped(res, 100))).toBe('hello world');
	});

	it('accepts a body of exactly the limit', async () => {
		const { res } = streamed([bytes('12345'), bytes('67890')], { 'content-length': '10' });
		expect((await readBodyCapped(res, 10)).byteLength).toBe(10);
	});

	it('returns an empty array for an empty or missing body', async () => {
		expect((await readBodyCapped(new Response(null), 10)).byteLength).toBe(0);
		expect((await readBodyCapped(new Response(''), 10)).byteLength).toBe(0);
	});

	it('refuses a Content-Length over the limit without reading the body', async () => {
		const { res, cancel, pulled } = streamed([bytes('x')], { 'content-length': '11' });
		await expect(readBodyCapped(res, 10)).rejects.toBeInstanceOf(BodyTooLargeError);
		expect(pulled()).toBeLessThanOrEqual(1); // at most what the stream pre-buffers
		expect(cancel).toHaveBeenCalled();
	});

	it('refuses a huge Content-Length', async () => {
		const { res } = streamed([bytes('x')], { 'content-length': String(10 * 1024 ** 3) });
		await expect(readBodyCapped(res, MAX_TEXT_BYTES)).rejects.toThrow(/over the .* byte limit/);
	});

	it('stops a body without Content-Length once it passes the limit', async () => {
		const { res, cancel } = streamed([bytes('123456'), bytes('789012'), bytes('345678')]);
		const err = await readBodyCapped(res, 10).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(BodyTooLargeError);
		expect((err as BodyTooLargeError).maxBytes).toBe(10);
		expect(cancel).toHaveBeenCalled();
	});

	it('stops a body that is bigger than its Content-Length says', async () => {
		const { res, cancel } = streamed([bytes('123456'), bytes('789012')], {
			'content-length': '5'
		});
		await expect(readBodyCapped(res, 10)).rejects.toBeInstanceOf(BodyTooLargeError);
		expect(cancel).toHaveBeenCalled();
	});

	it('ignores a Content-Length that is not a number and counts the bytes instead', async () => {
		const { res } = streamed([bytes('abc')], { 'content-length': 'lots' });
		expect((await readBodyCapped(res, 10)).byteLength).toBe(3);
		const big = streamed([bytes('123456789012')], { 'content-length': 'lots' });
		await expect(readBodyCapped(big.res, 10)).rejects.toBeInstanceOf(BodyTooLargeError);
	});

	it('cancels an endless stream at the default text limit', async () => {
		const chunk = new Uint8Array(1024 * 1024);
		const { res, cancel, pulled } = streamed(() => chunk);
		await expect(readBodyCapped(res, MAX_TEXT_BYTES)).rejects.toBeInstanceOf(BodyTooLargeError);
		expect(cancel).toHaveBeenCalled();
		// 25 MB in 1 MB chunks: the 26th chunk is one too many, a few more may be pre-buffered.
		expect(pulled()).toBeGreaterThanOrEqual(26);
		expect(pulled()).toBeLessThan(30);
	});
});

describe('readTextCapped', () => {
	it('decodes UTF-8 and keeps a BOM, so content hashes match earlier imports', async () => {
		const text = '\uFEFF{"Name":"Jörg 🏁"}';
		expect(await readTextCapped(new Response(text))).toBe(text);
	});

	it('replaces invalid UTF-8 instead of throwing', async () => {
		const res = new Response(new Uint8Array([0x61, 0xff, 0x62]));
		expect(await readTextCapped(res)).toBe('a\uFFFDb');
	});

	it('decodes a multi-byte character split across chunks', async () => {
		const all = bytes('ü');
		const { res } = streamed([all.slice(0, 1), all.slice(1)]);
		expect(await readTextCapped(res)).toBe('ü');
	});

	it('enforces the limit in bytes, not characters', async () => {
		await expect(readTextCapped(new Response('üü'), 3)).rejects.toBeInstanceOf(BodyTooLargeError);
		expect(await readTextCapped(new Response('üü'), 4)).toBe('üü');
	});
});

describe('fetchText', () => {
	it('returns the body and sends a user agent and a timeout signal', async () => {
		const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response('ok')));
		vi.stubGlobal('fetch', fetchMock);
		expect(await fetchText('http://example.test/a')).toBe('ok');
		const [url, init] = fetchMock.mock.calls[0]!;
		expect(url).toBe('http://example.test/a');
		expect((init?.headers as Record<string, string>)['user-agent']).toMatch(/scraper/);
		expect(init?.signal).toBeInstanceOf(AbortSignal);
	});

	it('fails on a too-large body without retrying', async () => {
		const fetchMock = vi.fn(() => Promise.resolve(new Response('x'.repeat(20))));
		vi.stubGlobal('fetch', fetchMock);
		await expect(fetchText('http://example.test/a', 3, 10)).rejects.toBeInstanceOf(
			BodyTooLargeError
		);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('fails on a too-large Content-Length without retrying', async () => {
		const fetchMock = vi.fn(() =>
			Promise.resolve(streamed([bytes('x')], { 'content-length': String(MAX_TEXT_BYTES + 1) }).res)
		);
		vi.stubGlobal('fetch', fetchMock);
		await expect(fetchText('http://example.test/a')).rejects.toBeInstanceOf(BodyTooLargeError);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('caps an endless body without Content-Length', async () => {
		const chunk = new Uint8Array(64 * 1024);
		const stream = streamed(() => chunk);
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve(stream.res))
		);
		await expect(fetchText('http://example.test/a', 1, 1024 * 1024)).rejects.toBeInstanceOf(
			BodyTooLargeError
		);
		expect(stream.cancel).toHaveBeenCalled();
	});

	it('throws HttpError on a 4xx without retrying', async () => {
		const fetchMock = vi.fn(() => Promise.resolve(new Response('nope', { status: 404 })));
		vi.stubGlobal('fetch', fetchMock);
		const err = await fetchText('http://example.test/a').catch((e: unknown) => e);
		expect(err).toBeInstanceOf(HttpError);
		expect((err as HttpError).status).toBe(404);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('retries 5xx responses and network errors', async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn<() => Promise<Response>>()
			.mockResolvedValueOnce(new Response('', { status: 502 }))
			.mockRejectedValueOnce(new TypeError('network'))
			.mockResolvedValueOnce(new Response('third time'));
		vi.stubGlobal('fetch', fetchMock);
		const p = fetchText('http://example.test/a');
		await vi.runAllTimersAsync();
		expect(await p).toBe('third time');
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it('gives up after the last attempt with the last error', async () => {
		vi.useFakeTimers();
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve(new Response('', { status: 503 })))
		);
		const p = fetchText('http://example.test/a', 2).catch((e: unknown) => e);
		await vi.runAllTimersAsync();
		const err = await p;
		expect(err).toBeInstanceOf(HttpError);
		expect((err as HttpError).status).toBe(503);
	});
});

describe('isSafeFileName', () => {
	it.each([
		'2026_12_8_22_21_PRACTICE',
		'2026_12_8_22_21_PRACTICE-time-attack',
		'2023_1_2_3_4_RACE',
		'a.b',
		'...a',
		'x'
	])('accepts %j', (name) => expect(isSafeFileName(name)).toBe(true));

	it.each([
		'',
		'.',
		'..',
		'...',
		'../etc/passwd',
		'/../x',
		'a/b',
		'a\\b',
		'..\\..\\x',
		'a b',
		'a\u0000b',
		'a\nb',
		'%2F..%2F',
		'ü',
		'C:x',
		'x'.repeat(201)
	])('refuses %j', (name) => expect(isSafeFileName(name)).toBe(false));

	it('accepts names up to 200 characters', () => {
		expect(isSafeFileName('x'.repeat(200))).toBe(true);
	});
});

describe('parseResultFiles', () => {
	const link = (name: string) => `<a href="/results/download/${name}.json">x</a>`;

	it('lists decoded file names once each, in page order', () => {
		const html = [
			link('2026_12_8_22_21_RACE'),
			link('2026_12_8_21_00_QUALIFY'),
			link('2026_12_8_22_21_RACE')
		].join('');
		expect(parseResultFiles(html)).toEqual(['2026_12_8_22_21_RACE', '2026_12_8_21_00_QUALIFY']);
	});

	it('decodes %-escapes that stay safe', () => {
		expect(parseResultFiles(link('2026_1_1_1_1_RACE%2Dx'))).toEqual(['2026_1_1_1_1_RACE-x']);
	});

	it('drops names that decode to path traversal', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const html = [
			link('%2F..%2F..%2Fetc%2Fpasswd'),
			link('..%2F..%2Fx'),
			link('%2e%2e'),
			link('%2E'),
			link('a%5Cb'),
			link('a%00b'),
			link('a%0Ab'),
			link('ok_name')
		].join('');
		expect(parseResultFiles(html)).toEqual(['ok_name']);
		expect(console.warn).toHaveBeenCalledTimes(7);
	});

	it('drops names with a malformed %-escape instead of throwing', () => {
		expect(parseResultFiles(link('%E0%A4%A') + link('good'))).toEqual(['good']);
	});

	it('does not match a raw "/" in the link', () => {
		expect(parseResultFiles(link('../x'))).toEqual([]);
	});

	it('finds nothing on a page without results', () => {
		expect(parseResultFiles('<html></html>')).toEqual([]);
	});
});

describe('parseResultsTitle', () => {
	it('reads the server title', () => {
		expect(parseResultsTitle('<title> Results / My Server | ACSM</title>')).toBe('My Server');
		expect(parseResultsTitle('<title>Results / Other</title>')).toBe('Other');
		expect(parseResultsTitle('<title>Home</title>')).toBeNull();
	});
});

describe('fetchResultsPage', () => {
	it('fetches the page and returns only safe names', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetchMock = vi.fn<typeof fetch>(() =>
			Promise.resolve(
				new Response(
					'<title>Results / S1 |</title>' +
						'<a href="/results/download/%2F..%2Fevil.json"></a>' +
						'<a href="/results/download/2026_1_1_1_1_RACE.json"></a>'
				)
			)
		);
		vi.stubGlobal('fetch', fetchMock);
		expect(await fetchResultsPage('http://example.test', 3)).toEqual({
			files: ['2026_1_1_1_1_RACE'],
			title: 'S1'
		});
		expect(fetchMock.mock.calls[0]![0]).toBe('http://example.test/results?page=3');
	});
});

describe('resultFileUrl', () => {
	it('encodes the file name', () => {
		expect(resultFileUrl('http://s', '2026_1_1_1_1_RACE')).toBe(
			'http://s/results/download/2026_1_1_1_1_RACE.json'
		);
		expect(resultFileUrl('http://s', '../x')).toBe('http://s/results/download/..%2Fx.json');
	});
});
