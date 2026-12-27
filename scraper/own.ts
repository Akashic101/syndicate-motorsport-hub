/**
 * `table[key]` for a lookup table keyed by text from outside (mod tags, folder names, JSON
 * keys). A plain `table[key]` also finds inherited members: "constructor", "toString",
 * "__proto__" or "hasOwnProperty" would return functions or Object.prototype.
 */
export function own<T>(table: Readonly<Record<PropertyKey, T>>, key: PropertyKey): T | undefined {
	return Object.hasOwn(table, key) ? table[key] : undefined;
}
