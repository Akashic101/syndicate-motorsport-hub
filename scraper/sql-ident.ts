/** Column names this code is willing to put into SQL text: plain lower-case identifiers. */
const COLUMN_RE = /^[a-z_][a-z0-9_]*$/;

/**
 * A Postgres identifier in double quotes, with embedded quotes doubled. Throws for names that
 * aren't plain column names, so an unexpected column fails loudly instead of being guessed.
 */
export function quoteIdent(name: string): string {
	if (!COLUMN_RE.test(name) || name.length > 63)
		throw new Error(`unexpected column name ${JSON.stringify(name)}`);
	return `"${name.replace(/"/g, '""')}"`;
}

/**
 * The `col = excluded.col, …` list of an `on conflict … do update set` for every column that
 * isn't part of the conflict key.
 */
export function updateSetClause(columns: readonly string[], key: readonly string[]): string {
	const update = columns.filter((c) => !key.includes(c));
	if (update.length === 0) throw new Error('nothing to update besides the key');
	return update
		.map((c) => {
			const q = quoteIdent(c);
			return `${q} = excluded.${q}`;
		})
		.join(', ');
}
