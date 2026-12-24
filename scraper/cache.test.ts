import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resultCachePath } from './cache.ts';

const DIR = '/tmp/cache-root';

describe('resultCachePath', () => {
	it('puts the file under cacheDir/host', () => {
		expect(resultCachePath(DIR, 'http://example.test:8092', '2026_1_1_1_1_RACE')).toBe(
			join(DIR, 'example.test_8092', '2026_1_1_1_1_RACE.json')
		);
	});

	it('resolves a relative cacheDir', () => {
		const path = resultCachePath('.cache/results', 'https://a.test', 'x');
		expect(path).toBe(resolve('.cache/results', 'a.test', 'x.json'));
	});

	it.each([
		'../../etc/passwd',
		'/../x',
		'..',
		'.',
		'...',
		'',
		'a/b',
		'a\\b',
		'..\\x',
		'a\u0000b',
		'%2F..%2Fx'
	])('refuses the file name %j', (name) => {
		expect(() => resultCachePath(DIR, 'http://example.test', name)).toThrow(/unsafe/);
	});

	it('keeps every accepted name inside the cache directory', () => {
		for (const name of ['..a', 'a..', '.hidden', 'x'.repeat(200)]) {
			const path = resultCachePath(DIR, 'http://example.test', name);
			expect(path.startsWith(resolve(DIR) + sep)).toBe(true);
		}
	});

	it('neutralises odd hosts', () => {
		// Userinfo and ports never reach the path; IPv6 brackets and ":" become "_".
		expect(resultCachePath(DIR, 'http://user:pw@[::1]:8080', 'x')).toBe(
			join(DIR, '___1__8080', 'x.json')
		);
	});

	it('refuses an invalid base URL', () => {
		expect(() => resultCachePath(DIR, 'not a url', 'x')).toThrow();
	});
});
