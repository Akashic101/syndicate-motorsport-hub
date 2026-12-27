import { describe, expect, it } from 'vitest';
import { isOwnStorageImage } from './images.ts';

const OWN = 'https://abcdefgh.supabase.co';
const PUBLIC = `${OWN}/storage/v1/object/public`;

describe('isOwnStorageImage', () => {
	it.each([
		`${PUBLIC}/posters/12.webp`,
		`${PUBLIC}/posters/12.webp?v=abc`,
		`${PUBLIC}/content/cars/ks_ferrari/preview.webp`,
		`${PUBLIC}/achievements/first_win.png`
	])('allows our public storage file %j', (url) => {
		expect(isOwnStorageImage(url, OWN)).toBe(true);
	});

	it.each([
		// Another Supabase project: the old allowlist let any of these through.
		'https://attacker.supabase.co/storage/v1/object/public/x/evil.png',
		'https://abcdefgh.supabase.co.evil.com/storage/v1/object/public/x.png',
		'https://evil.com/storage/v1/object/public/x.png',
		// Our project, but not public storage.
		`${OWN}/storage/v1/object/sign/wrapped/2026/x.webp`,
		`${OWN}/storage/v1/object/authenticated/wrapped/x.webp`,
		`${OWN}/rest/v1/accounts`,
		`${OWN}/auth/v1/user`,
		`${OWN}/storage/v1/object/public/../../rest/v1/accounts`,
		`${OWN}/storage/v1/object/publicx/a.png`,
		// Scheme and credential tricks.
		'http://abcdefgh.supabase.co/storage/v1/object/public/a.png',
		'https://user:pw@abcdefgh.supabase.co/storage/v1/object/public/a.png',
		'javascript:alert(1)',
		'data:image/png;base64,AAAA',
		'file:///etc/passwd',
		'http://127.0.0.1/storage/v1/object/public/a.png',
		'http://169.254.169.254/latest/meta-data/',
		'',
		'not a url'
	])('refuses %j', (url) => {
		expect(isOwnStorageImage(url, OWN)).toBe(false);
	});

	it('follows the configured project, including a local one', () => {
		const local = 'http://127.0.0.1:54321';
		expect(isOwnStorageImage(`${local}/storage/v1/object/public/posters/1.png`, local)).toBe(true);
		expect(isOwnStorageImage(`${PUBLIC}/posters/1.png`, local)).toBe(false);
	});

	it('refuses everything when the project URL is broken', () => {
		expect(isOwnStorageImage(`${PUBLIC}/posters/1.png`, '')).toBe(false);
		expect(isOwnStorageImage(`${PUBLIC}/posters/1.png`, 'nope')).toBe(false);
	});
});
