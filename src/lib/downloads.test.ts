import { describe, expect, it } from 'vitest';
import { modPageUrl } from './downloads.ts';

describe('modPageUrl', () => {
	it('keeps mod pages and creator sites', () => {
		for (const url of [
			'https://www.overtake.gg/downloads/some-track.123/',
			'https://www.racedepartment.com/downloads/some-car.456/',
			'https://www.patreon.com/posts/789',
			'https://store.racesimstudio.com/product/x'
		]) {
			expect(modPageUrl(url)).toBe(url);
		}
	});

	it('hides file hosts, including their subdomains', () => {
		for (const url of [
			'https://mega.nz/file/abc#key',
			'https://drive.google.com/file/d/abc/view',
			'https://drive.usercontent.google.com/download?id=abc',
			'https://www.mediafire.com/file/abc',
			'https://download1528.mediafire.com/abc/file.7z',
			'https://modsfire.com/abc',
			'https://onedrive.live.com/?id=abc',
			'https://we.tl/t-abc',
			'https://cloud.zalohuj.eu/abc'
		]) {
			expect(modPageUrl(url)).toBeNull();
		}
	});

	it('hides missing, broken and non-web links', () => {
		expect(modPageUrl(null)).toBeNull();
		expect(modPageUrl('')).toBeNull();
		expect(modPageUrl('not a url')).toBeNull();
		expect(modPageUrl('javascript:alert(1)')).toBeNull();
		expect(modPageUrl('https://notmega.nz.example.com/x')).toBe('https://notmega.nz.example.com/x');
	});
});
