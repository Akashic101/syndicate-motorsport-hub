import { isAbsolute, join, relative, resolve } from 'node:path';
import { isSafeFileName } from './http.ts';

/**
 * Where a downloaded result file is cached: `<cacheDir>/<host>/<fileName>.json`. The file name
 * comes from the server, so it is checked again here, and the final path must stay inside
 * cacheDir whatever the name or host contains.
 */
export function resultCachePath(cacheDir: string, baseUrl: string, fileName: string): string {
	if (!isSafeFileName(fileName))
		throw new Error(`unsafe result file name ${JSON.stringify(fileName)}`);
	const host = new URL(baseUrl).host.replace(/[^a-z0-9.-]/gi, '_').replace(/^\.+$/, '_');
	const root = resolve(cacheDir);
	const path = resolve(join(root, host, `${fileName}.json`));
	const rel = relative(root, path);
	if (!rel || rel.startsWith('..') || isAbsolute(rel))
		throw new Error(`cache path for ${JSON.stringify(fileName)} leaves the cache directory`);
	return path;
}
