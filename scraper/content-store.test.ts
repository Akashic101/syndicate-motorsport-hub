import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { keyFor, saveEach, sanitiseKey, storageKeys } from './content-store.ts';

const h8 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 8);

describe('sanitiseKey', () => {
	it.each([
		['abarth500', 'abarth500'],
		['ks_ferrari_488_gt3', 'ks_ferrari_488_gt3'],
		['a.b-c_d', 'a.b-c_d'],
		['a b', 'a_b'],
		['a  +  b', 'a_b'],
		['Nürburgring 2025 1.0', 'N_rburgring_2025_1.0'],
		['a/b', 'a_b'],
		['a\\b', 'a_b'],
		['', '_'],
		['!!!', '_'],
		['.hidden', '.hidden'],
		['a..b', 'a..b']
	])('%j -> %j', (name, key) => {
		expect(sanitiseKey(name)).toBe(key);
	});

	it.each([
		['.', '_'],
		['..', '__'],
		['...', '___'],
		['/..', '_..'],
		['../..', '.._..']
	])('neutralises the dot segment %j -> %j', (name, key) => {
		expect(sanitiseKey(name)).toBe(key);
		expect(key).not.toMatch(/^\.+$/);
		expect(key).not.toContain('/');
	});

	it('never produces a path separator or a dot-only segment', () => {
		for (const name of ['../../x', '..%2F..', '%2e%2e', '.\u0000.', '\u202e..', '..\n'])
			for (const seg of sanitiseKey(name).split('/')) expect(seg).not.toMatch(/^\.{0,2}$/);
	});
});

describe('storageKeys', () => {
	it('keeps the plain key for every name that maps uniquely', () => {
		const keys = storageKeys(['abarth500', 'a b', 'Nürburgring 2025', '']);
		expect(keys).toEqual(
			new Map([
				['abarth500', 'abarth500'],
				['a b', 'a_b'],
				['Nürburgring 2025', 'N_rburgring_2025'],
				['', '_']
			])
		);
	});

	it('gives a colliding name a hash, but keeps the key of the name that already is it', () => {
		const keys = storageKeys(['a_b', 'a b']);
		expect(keys.get('a_b')).toBe('a_b');
		expect(keys.get('a b')).toBe(`a_b-${h8('a b')}`);
	});

	it('does not depend on the order of the names', () => {
		const a = storageKeys(['a b', 'a_b', 'a+b']);
		const b = storageKeys(['a+b', 'a_b', 'a b']);
		expect(a).toEqual(b);
	});

	it('hashes every changed name when no name is the key itself', () => {
		const keys = storageKeys(['a b', 'a+b', 'a/b']);
		expect(new Set(keys.values()).size).toBe(3);
		for (const [name, key] of keys) expect(key).toBe(`a_b-${h8(name)}`);
	});

	it('separates dot segments from names that look like their replacement', () => {
		const keys = storageKeys(['..', '__', '.']);
		expect(keys.get('__')).toBe('__');
		expect(keys.get('..')).toBe(`__-${h8('..')}`);
		expect(keys.get('.')).toBe('_'); // alone in its group
	});

	it('separates a track without layouts from a layout called "_"', () => {
		const keys = storageKeys(['', '_']);
		expect(keys.get('_')).toBe('_');
		expect(keys.get('')).toBe(`_-${h8('')}`);
	});

	it('uses a longer hash when the short one is taken by another name', () => {
		const taken = `a_b-${h8('a b')}`;
		const keys = storageKeys(['a_b', 'a b', taken]);
		expect(keys.get(taken)).toBe(taken);
		expect(keys.get('a b')).toBe(`a_b-${createHash('sha256').update('a b').digest('hex')}`);
		expect(new Set(keys.values()).size).toBe(3);
	});

	it('gives every distinct name a distinct key', () => {
		const names = [
			'a b',
			'a_b',
			'a+b',
			'a-b',
			'A b',
			'..',
			'.',
			'__',
			'_',
			'',
			'x/y',
			'x\\y',
			'x y'
		];
		const keys = storageKeys(names);
		expect(keys.size).toBe(names.length);
		expect(new Set(keys.values()).size).toBe(names.length);
		for (const key of keys.values()) {
			expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
			expect(key).not.toMatch(/^\.+$/);
		}
	});

	it('treats duplicates of one name as one name', () => {
		expect(storageKeys(['a b', 'a b'])).toEqual(new Map([['a b', 'a_b']]));
	});
});

describe('keyFor', () => {
	it('uses the computed key, else the plain sanitised key', () => {
		const keys = storageKeys(['a_b', 'a b']);
		expect(keyFor(keys, 'a b')).toBe(`a_b-${h8('a b')}`);
		expect(keyFor(keys, 'other name')).toBe('other_name');
		expect(keyFor(keys, '..')).toBe('__');
	});
});

describe('saveEach', () => {
	it('saves every row in order', async () => {
		const save = vi.fn<(n: number) => Promise<void>>(() => Promise.resolve());
		const result = await saveEach([1, 2, 3], save, String, () => {});
		expect(save.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
		expect(result).toEqual({ saved: [1, 2, 3], failed: 0 });
	});

	it('logs a failing row and carries on with the rest', async () => {
		const warn = vi.fn();
		const save = vi.fn((n: number) => {
			if (n === 2)
				return Promise.reject(new Error('value too long for type character varying(64)'));
			// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
			if (n === 4) return Promise.reject('not an Error');
			return Promise.resolve();
		});
		const result = await saveEach([1, 2, 3, 4, 5], save, (n) => `row ${n}`, warn);
		expect(save).toHaveBeenCalledTimes(5);
		expect(result).toEqual({ saved: [1, 3, 5], failed: 2 });
		expect(warn).toHaveBeenCalledTimes(2);
		expect(warn.mock.calls[0]![0]).toContain('row 2');
		expect(warn.mock.calls[0]![0]).toContain('value too long');
		expect(warn.mock.calls[1]![0]).toContain('not an Error');
	});

	it('saves one at a time', async () => {
		let running = 0;
		let most = 0;
		await saveEach(
			[1, 2, 3],
			async () => {
				most = Math.max(most, ++running);
				await new Promise((r) => setTimeout(r, 1));
				running--;
			},
			String,
			() => {}
		);
		expect(most).toBe(1);
	});

	it('handles no rows', async () => {
		expect(await saveEach([], vi.fn(), String)).toEqual({ saved: [], failed: 0 });
	});

	it('warns on the console by default', async () => {
		const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
		await saveEach(
			['x'],
			() => Promise.reject(new Error('boom')),
			(r) => r
		);
		expect(spy).toHaveBeenCalledWith(expect.stringContaining('boom'));
		spy.mockRestore();
	});
});
