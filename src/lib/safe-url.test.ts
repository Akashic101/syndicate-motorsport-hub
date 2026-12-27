import { describe, expect, it } from 'vitest';
import { httpUrl, httpUrlFrom } from './safe-url.ts';

describe('httpUrl', () => {
	it('keeps absolute http and https links', () => {
		expect(httpUrl('https://example.com/a?b=1#c')).toBe('https://example.com/a?b=1#c');
		expect(httpUrl('http://138.201.226.34:8772/x')).toBe('http://138.201.226.34:8772/x');
		expect(httpUrl('  https://example.com  ')).toBe('https://example.com/');
		expect(httpUrl('HTTPS://EXAMPLE.COM/')).toBe('https://example.com/');
		// The URL parser normalises extra slashes into a host, as browsers do.
		expect(httpUrl('http:///example.com')).toBe('http://example.com/');
	});

	it.each([
		'javascript:alert(1)',
		'JavaScript:alert(1)',
		' javascript:alert(1)',
		'java\tscript:alert(1)',
		'java\nscript:alert(1)',
		'java\rscript:alert(1)',
		'\u0000javascript:alert(1)',
		'javascript\u007f:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'vbscript:msgbox(1)',
		'file:///etc/passwd',
		'ftp://example.com/x',
		'blob:https://example.com/uuid',
		'about:blank',
		'mailto:a@example.com',
		'//evil.com/x',
		'/relative/path',
		'relative',
		'https://',
		'https://exa mple.com',
		'',
		'   '
	])('rejects %j', (value) => {
		expect(httpUrl(value)).toBeNull();
	});

	it('rejects non-strings', () => {
		expect(httpUrl(null)).toBeNull();
		expect(httpUrl(undefined)).toBeNull();
		expect(httpUrl(42 as unknown as string)).toBeNull();
		expect(httpUrl({ toString: () => 'https://x.com' } as unknown as string)).toBeNull();
	});
});

describe('httpUrlFrom', () => {
	const BASE = 'http://138.201.226.34:8772';

	it('resolves relative paths against the base', () => {
		expect(httpUrlFrom('/replays/1.gif', BASE)).toBe('http://138.201.226.34:8772/replays/1.gif');
		expect(httpUrlFrom('replays/1.gif', BASE)).toBe('http://138.201.226.34:8772/replays/1.gif');
		expect(httpUrlFrom('replays/1.gif', `${BASE}/`)).toBe(
			'http://138.201.226.34:8772/replays/1.gif'
		);
	});

	it('keeps absolute http(s) links on other hosts', () => {
		expect(httpUrlFrom('https://cdn.example.com/a.gif', BASE)).toBe(
			'https://cdn.example.com/a.gif'
		);
	});

	it.each([
		'javascript:alert(document.cookie)',
		'JAVASCRIPT:alert(1)',
		'java\tscript:alert(1)',
		'data:image/svg+xml,<svg onload=alert(1)>',
		'vbscript:x',
		'file:///etc/passwd'
	])('rejects %j even with a base', (value) => {
		expect(httpUrlFrom(value, BASE)).toBeNull();
	});

	it('rejects empty values and bad bases', () => {
		expect(httpUrlFrom('', BASE)).toBeNull();
		expect(httpUrlFrom(null, BASE)).toBeNull();
		expect(httpUrlFrom(undefined, BASE)).toBeNull();
		expect(httpUrlFrom('/x', 'not a url')).toBeNull();
		expect(httpUrlFrom('/x', 'javascript:alert(1)')).toBeNull();
	});
});
