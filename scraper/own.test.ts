import { describe, expect, it } from 'vitest';
import { own } from './own.ts';

const TABLE: Record<string, string> = { rwd: 'RWD', race: 'Race' };

describe('own', () => {
	it('finds own keys', () => {
		expect(own(TABLE, 'rwd')).toBe('RWD');
		expect(own(TABLE, 'race')).toBe('Race');
	});

	it.each([
		'constructor',
		'toString',
		'valueOf',
		'hasOwnProperty',
		'isPrototypeOf',
		'propertyIsEnumerable',
		'toLocaleString',
		'__proto__',
		'__defineGetter__',
		'__lookupGetter__',
		'missing',
		''
	])('returns undefined for %j', (key) => {
		expect(own(TABLE, key)).toBeUndefined();
	});

	it('works with numeric keys', () => {
		const status: Record<number, string> = { 1: 'scheduled' };
		expect(own(status, 1)).toBe('scheduled');
		expect(own(status, 2)).toBeUndefined();
	});

	it('finds an own "__proto__" key from JSON', () => {
		const parsed = JSON.parse('{"__proto__": "x", "constructor": "y"}') as Record<string, string>;
		expect(own(parsed, '__proto__')).toBe('x');
		expect(own(parsed, 'constructor')).toBe('y');
	});

	it('works on objects without a prototype', () => {
		const bare = Object.assign(Object.create(null) as Record<string, number>, { a: 1 });
		expect(own(bare, 'a')).toBe(1);
		expect(own(bare, 'toString')).toBeUndefined();
	});
});
