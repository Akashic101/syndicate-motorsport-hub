import { describe, expect, it } from 'vitest';
import { quoteIdent, updateSetClause } from './sql-ident.ts';

describe('quoteIdent', () => {
	it.each([
		['model', '"model"'],
		['track_name', '"track_name"'],
		['_x1', '"_x1"'],
		['a'.repeat(63), `"${'a'.repeat(63)}"`]
	])('quotes %j', (name, quoted) => {
		expect(quoteIdent(name)).toBe(quoted);
	});

	it.each([
		'a"b',
		'x" = 1; drop table public.content_cars; --',
		'"',
		'',
		'Model',
		'1abc',
		'a b',
		'a-b',
		'a.b',
		'a;b',
		"a'b",
		'a\u0000b',
		'ä',
		'a'.repeat(64)
	])('refuses %j', (name) => {
		expect(() => quoteIdent(name)).toThrow(/unexpected column name/);
	});
});

describe('updateSetClause', () => {
	it('sets every column except the key', () => {
		expect(updateSetClause(['model', 'name', 'brand'], ['model'])).toBe(
			'"name" = excluded."name", "brand" = excluded."brand"'
		);
	});

	it('handles a composite key', () => {
		expect(
			updateSetClause(
				['track_name', 'track_config', 'name', 'map_url'],
				['track_name', 'track_config']
			)
		).toBe('"name" = excluded."name", "map_url" = excluded."map_url"');
	});

	it('refuses a column name with a quote instead of splicing it into SQL', () => {
		expect(() =>
			updateSetClause(['path', 'x" = excluded."x"; drop table t; --'], ['path'])
		).toThrow(/unexpected column name/);
	});

	it('refuses an update with nothing besides the key', () => {
		expect(() => updateSetClause(['path'], ['path'])).toThrow(/nothing to update/);
	});

	it('does not validate key columns it leaves out', () => {
		// Key columns are passed to postgres.js as identifiers, not spliced into text.
		expect(updateSetClause(['Odd Key', 'value'], ['Odd Key'])).toBe('"value" = excluded."value"');
	});
});
