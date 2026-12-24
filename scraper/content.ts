/**
 * Car and track catalogue: reads the /cars and /tracks pages of every enabled server plus
 * each item's ui_car.json / ui_track.json, compresses the preview images, skins and track
 * maps to WebP, uploads them to the public "content" storage bucket and saves everything in
 * public.content_cars / public.content_tracks.
 *
 *   bun run scrape:content                    everything
 *   bun run scrape:content --no-images     data only
 *   bun run scrape:content --only cars --limit 20
 *
 * Images are only downloaded again when the server's copy changed (ETag, If-None-Match).
 * Needs DATABASE_URL, SUPABASE_URL and SCRAPER_SUPABASE_SERVICE_ROLE_KEY.
 */
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import {
	classifyTags,
	lastPage,
	lenientJson,
	parseCarJson,
	parseCarList,
	parseSkins,
	parseTrackJson,
	parseTrackList,
	safeDecodeURIComponent,
	type CarListEntry,
	type TrackListEntry
} from './content-parse.ts';
import { keyFor, saveEach, storageKeys } from './content-store.ts';
import { connect, enabledServers, refreshStats, syncTrackInfo, type Server } from './db.ts';
import { fetchText, HttpError, readBodyCapped } from './http.ts';
import { openImage } from './image.ts';
import { MAX_IMAGE_BYTES } from './limits.ts';

const { values } = parseArgs({
	options: {
		only: { type: 'string' }, // cars | tracks
		limit: { type: 'string' },
		'no-images': { type: 'boolean', default: false },
		server: { type: 'string', multiple: true },
		bucket: { type: 'string', default: 'content' },
		concurrency: { type: 'string', default: '4' },
		'max-skins': { type: 'string', default: '12' }
	}
});
const limit = values.limit ? Number(values.limit) : Infinity;
const withImages = !values['no-images'];
const concurrency = Number(values.concurrency);
const maxSkins = Number(values['max-skins']);
const USER_AGENT = 'simracing-results-scraper/1.0';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');
const sql = connect(databaseUrl);

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey =
	process.env.SCRAPER_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (withImages && (!supabaseUrl || !serviceKey))
	throw new Error(
		'Images need SUPABASE_URL and SCRAPER_SUPABASE_SERVICE_ROLE_KEY (or use --no-images)'
	);
const storage =
	withImages && supabaseUrl && serviceKey
		? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } }).storage
		: null;

/** Runs fn over items with at most `size` in flight. */
async function pool<T, R>(items: T[], size: number, fn: (item: T, i: number) => Promise<R>) {
	const out: R[] = [];
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(size, items.length) }, async () => {
			while (next < items.length) {
				const i = next++;
				out[i] = await fn(items[i]!, i);
			}
		})
	);
	return out;
}

const segment = (s: string) => encodeURIComponent(s);
const contentUrl = (base: string, ...parts: string[]) =>
	`${base}/content/${parts.map(segment).join('/')}`;

async function tryJson(url: string): Promise<Record<string, unknown> | null> {
	try {
		return lenientJson(await fetchText(url));
	} catch (err) {
		if (err instanceof HttpError && err.status === 404) return null;
		throw err;
	}
}

// ---------------------------------------------------------------------------------------
// Images

type ImageKind = 'preview' | 'thumb' | 'map';
const SIZES: Record<ImageKind, { width: number; quality: number }> = {
	preview: { width: 960, quality: 78 },
	thumb: { width: 360, quality: 72 },
	map: { width: 800, quality: 85 }
};

const known = new Map<string, string | null>(); // storage path -> source etag
let imagesUploaded = 0;
let imagesSkipped = 0;
let imagesMissing = 0;
let bytesUploaded = 0;

async function loadKnownImages() {
	const rows = await sql<{ path: string; source_etag: string | null }[]>`
		select path, source_etag from public.content_images`;
	for (const r of rows) known.set(r.path, r.source_etag);
}

async function ensureBucket() {
	if (!storage) return;
	const { data } = await storage.getBucket(values.bucket);
	if (data) return;
	console.log(`Creating public bucket "${values.bucket}"`);
	const { error } = await storage.createBucket(values.bucket, {
		public: true,
		allowedMimeTypes: ['image/webp'],
		fileSizeLimit: '2MB'
	});
	if (error) throw new Error(`Could not create bucket: ${error.message}`);
}

const publicUrl = (path: string) =>
	`${supabaseUrl}/storage/v1/object/public/${values.bucket}/${path.split('/').map(segment).join('/')}`;

/**
 * Makes sure a compressed copy of `sourceUrl` exists at `path` in the bucket and returns its
 * public URL, or null if the server has no such image.
 */
async function storeImage(
	path: string,
	sourceUrl: string,
	kind: ImageKind
): Promise<string | null> {
	if (!storage) return null;
	// The servers refuse HEAD, so ask with the stored ETag: 304 means our copy is current.
	const previous = known.get(path);
	const res = await fetch(sourceUrl, {
		headers: {
			'user-agent': USER_AGENT,
			...(previous ? { 'if-none-match': previous } : {})
		},
		signal: AbortSignal.timeout(60_000)
	}).catch(() => null);
	if (res?.status === 304) {
		imagesSkipped++;
		return publicUrl(path);
	}
	if (!res || !res.ok) {
		imagesMissing++;
		return null;
	}
	const etag =
		res.headers.get('etag') ??
		`${res.headers.get('last-modified') ?? ''}|${res.headers.get('content-length') ?? ''}`;
	if (previous && previous === etag) {
		await res.body?.cancel();
		imagesSkipped++;
		return publicUrl(path);
	}
	const { width, quality } = SIZES[kind];
	let webp: Buffer;
	try {
		// Capped download, and sharp refuses decompression bombs.
		webp = await openImage(await readBodyCapped(res, MAX_IMAGE_BYTES))
			.rotate()
			.resize({ width, withoutEnlargement: true })
			.webp({ quality, effort: 5, alphaQuality: 90 })
			.toBuffer();
	} catch {
		imagesMissing++; // corrupt, unsupported, too large or too many pixels
		return null;
	}
	// Storage occasionally rejects bursts ("Too many connections"): back off and retry.
	for (let attempt = 1; ; attempt++) {
		const { error } = await storage.from(values.bucket).upload(path, webp, {
			contentType: 'image/webp',
			upsert: true,
			cacheControl: '604800'
		});
		if (!error) break;
		if (attempt >= 6) throw new Error(`upload ${path}: ${error.message}`);
		await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
	}
	await sql`
		insert into public.content_images (path, source_url, source_etag, updated_at)
		values (${path}, ${sourceUrl}, ${etag}, now())
		on conflict (path) do update set source_url = excluded.source_url, source_etag = excluded.source_etag, updated_at = now()`;
	known.set(path, etag);
	imagesUploaded++;
	bytesUploaded += webp.length;
	return publicUrl(path);
}

// ---------------------------------------------------------------------------------------
// Listing

async function listAll<T>(
	server: Server,
	page: 'cars' | 'tracks',
	parse: (html: string) => T[]
): Promise<T[]> {
	const first = await fetchText(`${server.base_url}/${page}?page=0`).catch((err: unknown) => {
		if (err instanceof HttpError && err.status === 404) return '';
		throw err;
	});
	if (!first) return [];
	const pages = Array.from({ length: lastPage(first) }, (_, i) => i + 1);
	const rest = await pool(pages, 3, (p) => fetchText(`${server.base_url}/${page}?page=${p}`));
	return [first, ...rest].flatMap(parse);
}

interface Seen<T> {
	entry: T;
	servers: Server[];
}

function collect<T>(lists: [Server, T[]][], id: (t: T) => string): Map<string, Seen<T>> {
	const all = new Map<string, Seen<T>>();
	for (const [server, entries] of lists)
		for (const e of entries) {
			const seen = all.get(id(e));
			if (seen) seen.servers.push(server);
			else all.set(id(e), { entry: e, servers: [server] });
		}
	return all;
}

// ---------------------------------------------------------------------------------------
// Cars

/** `modelKey`: the car's storage folder name, unique among all cars (see storageKeys). */
async function scrapeCar({ entry, servers }: Seen<CarListEntry>, modelKey: string) {
	// Not every server has the skins of every car (Kunos cars often have none): use the first
	// server that does, so images and data come from the same place.
	let base = servers[0]!.base_url;
	let detail = '';
	for (const server of servers) {
		const html = await fetchText(`${server.base_url}/car/${segment(entry.model)}`).catch(() => '');
		if (!detail) detail = html;
		if (parseSkins(html, entry.model).length > 0) {
			base = server.base_url;
			detail = html;
			break;
		}
	}
	const json = await tryJson(contentUrl(base, 'cars', entry.model, 'ui', 'ui_car.json'));
	const info = parseCarJson(json);
	const tags = [...new Set([...info.tags, ...entry.tags])];
	const { drivetrain, transmission, series } = classifyTags(tags);
	const skins = parseSkins(detail, entry.model);
	const listed = /\/skins\/([^/]+)\/preview\.jpg$/.exec(entry.previewPath ?? '')?.[1];
	const firstSkin =
		listed && skins.includes(safeDecodeURIComponent(listed))
			? listed
			: (skins[0] ?? listed ?? null);

	let imageUrl: string | null = null;
	const skinImages: { skin: string; url: string }[] = [];
	if (withImages) {
		const skinKeys = storageKeys(skins);
		if (firstSkin)
			imageUrl = await storeImage(
				`cars/${modelKey}/preview.webp`,
				contentUrl(
					base,
					'cars',
					entry.model,
					'skins',
					safeDecodeURIComponent(firstSkin),
					'preview.jpg'
				),
				'preview'
			);
		for (const skin of skins.slice(0, maxSkins)) {
			const url = await storeImage(
				`cars/${modelKey}/skins/${keyFor(skinKeys, skin)}.webp`,
				contentUrl(base, 'cars', entry.model, 'skins', skin, 'preview.jpg'),
				'thumb'
			);
			if (url) skinImages.push({ skin, url });
		}
	}

	return {
		model: entry.model,
		name: entry.name || info.name || entry.model,
		brand: info.brand,
		class: info.class,
		country: info.country,
		year: info.year,
		author: info.author,
		description: info.description,
		tags,
		series,
		drivetrain,
		transmission,
		is_mod: entry.isMod,
		download_url: entry.downloadUrl,
		bhp: info.bhp,
		torque_nm: info.torqueNm,
		weight_kg: info.weightKg,
		top_speed_kmh: info.topSpeedKmh,
		acceleration_s: info.accelerationS,
		pw_ratio: info.pwRatio,
		specs: info.specs,
		skins,
		image_url: imageUrl,
		skin_images: skinImages,
		server_ids: servers.map((s) => s.id)
	};
}

// ---------------------------------------------------------------------------------------
// Tracks

/** `folder`: the layout's storage folder, unique among all tracks and layouts (see storageKeys). */
async function scrapeLayout(
	entry: TrackListEntry,
	layout: string,
	servers: Server[],
	folder: string
) {
	const base = servers[0]!.base_url;
	const ui = layout ? ['tracks', entry.track, 'ui', layout] : ['tracks', entry.track, 'ui'];
	const info = parseTrackJson(await tryJson(contentUrl(base, ...ui, 'ui_track.json')));
	const previewUrl = withImages
		? await storeImage(`${folder}/preview.webp`, contentUrl(base, ...ui, 'preview.png'), 'preview')
		: null;
	const mapUrl = withImages
		? await storeImage(
				`${folder}/map.webp`,
				contentUrl(
					base,
					...(layout ? ['tracks', entry.track, layout] : ['tracks', entry.track]),
					'map.png'
				),
				'map'
			)
		: null;
	return {
		track_name: entry.track,
		track_config: layout,
		name: info.name ?? (layout ? `${entry.title} ${layout}` : entry.title),
		track_title: entry.title,
		country: info.country,
		city: info.city,
		description: info.description,
		tags: info.tags,
		length_m: info.lengthM,
		width: info.width,
		pitboxes: info.pitboxes,
		run: info.run,
		year: info.year,
		author: info.author,
		is_mod: entry.isMod,
		download_url: entry.downloadUrl,
		preview_url: previewUrl,
		map_url: mapUrl,
		server_ids: servers.map((s) => s.id)
	};
}

// ---------------------------------------------------------------------------------------

async function main() {
	const servers = await enabledServers(sql, values.server);
	if (withImages) {
		await ensureBucket();
		await loadKnownImages();
	}
	const doCars = values.only !== 'tracks';
	const doTracks = values.only !== 'cars';
	const full = limit === Infinity && !values.server?.length;
	const started = Date.now();

	if (doCars) {
		const lists = await Promise.all(
			servers.map(
				async (s) => [s, await listAll(s, 'cars', parseCarList)] as [Server, CarListEntry[]]
			)
		);
		for (const [s, l] of lists) console.log(`${s.slug}: ${l.length} cars`);
		const allCars = collect(lists, (c) => c.model);
		// Keys from every listed model (not only the --limit ones), so they don't depend on it.
		const modelKeys = storageKeys(allCars.keys());
		const cars = [...allCars.values()].slice(0, limit);
		console.log(`Cars: ${cars.length} unique`);
		let done = 0;
		const rows = await pool(cars, concurrency, async (c) => {
			const row = await scrapeCar(c, keyFor(modelKeys, c.entry.model)).catch((err: unknown) => {
				console.warn(`  ${c.entry.model}: ${err instanceof Error ? err.message : String(err)}`);
				return null;
			});
			if (++done % 50 === 0)
				console.log(`  cars ${done}/${cars.length} (${imagesUploaded} images uploaded)`);
			return row;
		});
		const ok = rows.filter((r) => r !== null);
		// One row that the database refuses must not stop the rest (or the tracks after them).
		const carsSaved = await saveEach(
			ok,
			(r) => sql`
				insert into public.content_cars ${sql({ ...r, specs: sql.json(r.specs as never), skin_images: sql.json(r.skin_images), updated_at: new Date() } as never)}
				on conflict (model) do update set
					name = excluded.name, brand = excluded.brand, class = excluded.class, country = excluded.country,
					year = excluded.year, author = excluded.author, description = excluded.description,
					tags = excluded.tags, series = excluded.series, drivetrain = excluded.drivetrain,
					transmission = excluded.transmission, is_mod = excluded.is_mod, download_url = excluded.download_url,
					bhp = excluded.bhp, torque_nm = excluded.torque_nm, weight_kg = excluded.weight_kg,
					top_speed_kmh = excluded.top_speed_kmh, acceleration_s = excluded.acceleration_s,
					pw_ratio = excluded.pw_ratio, specs = excluded.specs, skins = excluded.skins,
					image_url = coalesce(excluded.image_url, public.content_cars.image_url),
					skin_images = case when jsonb_array_length(excluded.skin_images) > 0 then excluded.skin_images else public.content_cars.skin_images end,
					server_ids = excluded.server_ids, updated_at = now()`,
			(r) => `car ${r.model}`
		);
		// Cars no longer installed on any server disappear from the catalogue.
		if (full && ok.length === cars.length) {
			const gone =
				await sql`delete from public.content_cars where model <> all(${ok.map((r) => r.model)}) returning model`;
			if (gone.length) console.log(`Removed ${gone.length} cars no longer on any server`);
		}
		console.log(
			`Saved ${carsSaved.saved.length} cars (${cars.length - ok.length} failed to scrape, ${carsSaved.failed} failed to save)`
		);
	}

	if (doTracks) {
		const lists = await Promise.all(
			servers.map(
				async (s) => [s, await listAll(s, 'tracks', parseTrackList)] as [Server, TrackListEntry[]]
			)
		);
		for (const [s, l] of lists) console.log(`${s.slug}: ${l.length} tracks`);
		const allTracks = collect(lists, (t) => t.track);
		const trackKeys = storageKeys(allTracks.keys());
		const tracks = [...allTracks.values()].slice(0, limit);
		const layouts = tracks.flatMap(({ entry, servers }) => {
			const layoutKeys = storageKeys(entry.layouts); // '' (no layouts) becomes "_"
			const folder = (layout: string) =>
				`tracks/${keyFor(trackKeys, entry.track)}/${keyFor(layoutKeys, layout)}`;
			return entry.layouts.map((layout) => ({
				entry,
				layout,
				servers,
				folder: folder(layout)
			}));
		});
		console.log(`Tracks: ${tracks.length} unique, ${layouts.length} layouts`);
		const rows = await pool(layouts, concurrency, ({ entry, layout, servers, folder }) =>
			scrapeLayout(entry, layout, servers, folder).catch((err: unknown) => {
				console.warn(
					`  ${entry.track}/${layout}: ${err instanceof Error ? err.message : String(err)}`
				);
				return null;
			})
		);
		const ok = rows.filter((r) => r !== null);
		const tracksSaved = await saveEach(
			ok,
			(r) => sql`
				insert into public.content_tracks ${sql({ ...r, updated_at: new Date() } as never)}
				on conflict (track_name, track_config) do update set
					name = excluded.name, track_title = excluded.track_title, country = excluded.country,
					city = excluded.city, description = excluded.description, tags = excluded.tags,
					length_m = excluded.length_m, width = excluded.width, pitboxes = excluded.pitboxes,
					run = excluded.run, year = excluded.year, author = excluded.author, is_mod = excluded.is_mod,
					download_url = excluded.download_url,
					preview_url = coalesce(excluded.preview_url, public.content_tracks.preview_url),
					map_url = coalesce(excluded.map_url, public.content_tracks.map_url),
					server_ids = excluded.server_ids, updated_at = now()`,
			(r) => `track ${r.track_name}/${r.track_config}`
		);
		if (full && ok.length === layouts.length) {
			const gone = await sql`
				delete from public.content_tracks t
				where not exists (
					select 1 from unnest(${ok.map((r) => r.track_name)}::text[], ${ok.map((r) => r.track_config)}::text[]) k(n, c)
					where k.n = t.track_name and k.c = t.track_config
				) returning track_name`;
			if (gone.length) console.log(`Removed ${gone.length} layouts no longer on any server`);
		}
		console.log(
			`Saved ${tracksSaved.saved.length} track layouts (${layouts.length - ok.length} failed to scrape, ${tracksSaved.failed} failed to save)`
		);
		// Readable circuit names, years and layouts for installed tracks too (same rules as sessions).
		console.log(`Track names: ${await syncTrackInfo(sql)} written`);
	}

	await refreshStats(sql);
	console.log(
		`Images: ${imagesUploaded} uploaded (${(bytesUploaded / 1e6).toFixed(1)} MB), ${imagesSkipped} unchanged, ${imagesMissing} missing on the server · ${Math.round((Date.now() - started) / 1000)}s`
	);
}

try {
	await main();
} finally {
	await sql.end();
}
