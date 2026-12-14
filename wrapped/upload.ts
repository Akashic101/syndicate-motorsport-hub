/**
 * Uploads generated Wrapped cards to Supabase Storage.
 *
 *   bun run wrapped:upload                 upload everything in .cache/wrapped/out/<year>
 *   bun run wrapped:upload --dry-run    show what would change, upload nothing
 *
 * Layout in the bucket (default "wrapped"):
 *   <year>/index.json                 every driver: guid, name, discordId, version, files
 *   <year>/<steam guid>/manifest.json one driver, without the Discord id: anyone can read it
 *                                     once the driver shares their Wrapped
 *   <year>/<steam guid>/01-intro.webp …, share.webp
 *
 * Re-running replaces files in place (same paths). A driver whose images did not change is
 * skipped; images or drivers that no longer exist locally are deleted from the bucket.
 * `version` is a hash of a driver's images: add it to the URL (?v=…) so Discord's image
 * cache fetches the new picture after a regeneration.
 *
 * Needs SUPABASE_URL and SCRAPER_SUPABASE_SERVICE_ROLE_KEY (upload only; never used by the website).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { connectUrl } from './db.ts';
import { loadAllDiscordLinks } from './links.ts';

const { values } = parseArgs({
	options: {
		year: { type: 'string', default: '2026' },
		out: { type: 'string', default: '.cache/wrapped/out' },
		bucket: { type: 'string', default: 'wrapped' },
		'dry-run': { type: 'boolean', default: false },
		quality: { type: 'string', default: '90' }
	}
});
const year = values.year;
const root = join(values.out, year);
const dry = values['dry-run'];
const quality = Number(values.quality);

const url = process.env.SUPABASE_URL;
const key = process.env.SCRAPER_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url) throw new Error('SUPABASE_URL is not set');
if (!key && !dry)
	throw new Error('SCRAPER_SUPABASE_SERVICE_ROLE_KEY is not set (needed to upload)');
const supabase = createClient(url, key ?? 'dry-run', { auth: { persistSession: false } });
const storage = supabase.storage.from(values.bucket);

type FileEntry = { name: string; width: number; height: number; bytes: number };
type Manifest = {
	year: number;
	guid: string;
	name: string;
	version: string;
	generatedAt: string;
	files: FileEntry[];
};

async function ensureBucket() {
	const { data } = await supabase.storage.getBucket(values.bucket);
	if (data) return;
	console.log(`Creating private bucket "${values.bucket}"`);
	if (dry) return;
	const { error } = await supabase.storage.createBucket(values.bucket, {
		public: false, // cards are served by the website with signed URLs (see supabase/migrations/20261210190000_wrapped_private.sql)
		allowedMimeTypes: ['image/webp', 'application/json'],
		fileSizeLimit: '5MB'
	});
	if (error) throw new Error(`Could not create bucket: ${error.message}`);
}

async function remoteManifest(guid: string): Promise<Manifest | null> {
	const { data } = await storage.download(`${year}/${guid}/manifest.json`);
	if (!data) return null;
	try {
		return JSON.parse(await data.text()) as Manifest;
	} catch {
		return null;
	}
}

async function put(path: string, body: Buffer, contentType: string) {
	if (dry) return;
	const { error } = await storage.upload(path, body, {
		contentType,
		upsert: true,
		cacheControl: '3600'
	});
	if (error) throw new Error(`${path}: ${error.message}`);
}

async function remove(paths: string[]) {
	if (dry || paths.length === 0) return;
	const { error } = await storage.remove(paths);
	if (error) throw new Error(`delete: ${error.message}`);
}

async function listNames(prefix: string): Promise<string[]> {
	const names: string[] = [];
	for (let offset = 0; ; offset += 1000) {
		const { data, error } = await storage.list(prefix, { limit: 1000, offset });
		if (error) throw new Error(`list ${prefix}: ${error.message}`);
		names.push(...data.map((f) => f.name));
		if (data.length < 1000) return names;
	}
}

async function uploadDriver(
	guid: string,
	discordId: string | null
): Promise<Manifest & { discordId: string | null; changed: boolean }> {
	const dir = join(root, guid);
	const stats = JSON.parse(readFileSync(join(dir, 'stats.json'), 'utf8')) as {
		racing: { name: string };
	};
	const pngs = readdirSync(dir)
		.filter((f) => f.endsWith('.png'))
		.sort();
	const images = await Promise.all(
		pngs.map(async (png) => {
			const { data, info } = await sharp(join(dir, png))
				.webp({ quality, effort: 5 })
				.toBuffer({ resolveWithObject: true });
			return { name: png.replace(/\.png$/, '.webp'), data, width: info.width, height: info.height };
		})
	);
	const hash = createHash('sha256');
	for (const i of images) hash.update(i.name).update(i.data);
	const version = hash.digest('hex').slice(0, 12);

	const manifest: Manifest = {
		year: Number(year),
		guid,
		name: stats.racing.name,
		version,
		generatedAt: new Date().toISOString(),
		files: images.map((i) => ({
			name: i.name,
			width: i.width,
			height: i.height,
			bytes: i.data.length
		}))
	};

	const before = dry && !key ? null : await remoteManifest(guid);
	const manifestFile = () =>
		put(
			`${year}/${guid}/manifest.json`,
			Buffer.from(JSON.stringify(manifest, null, 2)),
			'application/json'
		);
	if (before?.version === version && before.name === manifest.name) {
		// Manifests from before the Discord id moved to index.json only: rewrite them once.
		if ('discordId' in before) {
			await manifestFile();
			return { ...manifest, discordId, changed: true };
		}
		return { ...before, discordId, changed: false };
	}

	for (const i of images) await put(`${year}/${guid}/${i.name}`, i.data, 'image/webp');
	// Slides that no longer exist (e.g. Discord slides after unlinking).
	if (before) {
		const keep = new Set(images.map((i) => i.name));
		await remove(
			before.files.filter((f) => !keep.has(f.name)).map((f) => `${year}/${guid}/${f.name}`)
		);
	}
	await manifestFile();
	return { ...manifest, discordId, changed: true };
}

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const out: R[] = [];
	let next = 0;
	await Promise.all(
		Array.from({ length: size }, async () => {
			while (next < items.length) {
				const i = next++;
				out[i] = await fn(items[i]!);
			}
		})
	);
	return out;
}

async function main() {
	if (!existsSync(root)) throw new Error(`${root} not found: generate first (bun run wrapped)`);
	const guids = readdirSync(root).filter(
		(g) => /^\d{17}$/.test(g) && existsSync(join(root, g, 'stats.json'))
	);

	const discordSql = process.env.DISCORD_DATABASE_URL
		? connectUrl('DISCORD_DATABASE_URL', process.env.DISCORD_DATABASE_URL)
		: null;
	const links = await loadAllDiscordLinks(discordSql);
	await discordSql?.end();

	if (key) await ensureBucket();
	console.log(
		`${dry ? '[dry run] ' : ''}Uploading ${guids.length} drivers to bucket "${values.bucket}" (${year}/)`
	);

	let done = 0;
	let bytes = 0;
	const manifests = await pool(guids, 6, async (guid) => {
		const m = await uploadDriver(guid, links.get(guid) ?? null);
		done++;
		if (m.changed) bytes += m.files.reduce((s, f) => s + f.bytes, 0);
		if (m.changed || done % 25 === 0)
			console.log(
				`[${done}/${guids.length}] ${m.name}: ${m.changed ? `${m.files.length} images` : 'unchanged'}`
			);
		return m;
	});

	// Drivers that are no longer generated (renamed, excluded) are removed from the bucket.
	if (key) {
		const local = new Set(guids);
		const stale = (await listNames(year)).filter((n) => /^\d{17}$/.test(n) && !local.has(n));
		for (const g of stale) {
			const files = await listNames(`${year}/${g}`);
			console.log(`Removing ${g} (${files.length} files): no longer generated`);
			await remove(files.map((f) => `${year}/${g}/${f}`));
		}
	}

	const index = manifests
		.map(({ guid, name, discordId, version, files }) => ({
			guid,
			name,
			discordId,
			version,
			files: files.map((f) => f.name)
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
	await put(
		`${year}/index.json`,
		Buffer.from(
			JSON.stringify(
				{ year: Number(year), updatedAt: new Date().toISOString(), drivers: index },
				null,
				2
			)
		),
		'application/json'
	);
	const changed = manifests.filter((m) => m.changed).length;
	console.log(
		`${dry ? '[dry run] would upload' : 'Uploaded'} ${changed} changed driver(s), ${(bytes / 1e6).toFixed(0)} MB; ${manifests.length - changed} unchanged`
	);
	if (!dry) console.log(`Index: ${values.bucket}/${year}/index.json (private: service role only)`);
}

await main();
