/**
 * Whether a link preview may fetch this picture: only public files in our own Supabase
 * project's storage. Any other host (another Supabase project, an internal address) is
 * refused, so a stored URL can't make the server fetch arbitrary things.
 */
export function isOwnStorageImage(url: string, supabaseUrl: string): boolean {
	let parsed: URL;
	let own: URL;
	try {
		parsed = new URL(url);
		own = new URL(supabaseUrl);
	} catch {
		return false;
	}
	if (parsed.protocol !== 'https:' && own.protocol === 'https:') return false;
	if (parsed.origin !== own.origin) return false;
	if (parsed.username || parsed.password) return false;
	// The URL parser has already resolved "..", so this is the real path.
	return parsed.pathname.startsWith('/storage/v1/object/public/');
}
