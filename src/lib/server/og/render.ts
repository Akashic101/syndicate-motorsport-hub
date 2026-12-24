import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import decodeWebp, { init as initWebp } from '@jsquash/webp/decode.js';
import { encode as encodePng } from 'fast-png';
import { read } from '$app/server';
import { SUPABASE_URL } from '$app/env/private';
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm?url';
import webpWasm from '@jsquash/webp/codec/dec/webp_dec.wasm?url';
import saira400 from './fonts/saira-400.ttf';
import saira600 from './fonts/saira-600.ttf';
import saira800 from './fonts/saira-800.ttf';
import raceSport from './fonts/race-sport.ttf';
import logo from '#lib/assets/syndicate-logo.svg?raw';
import { nation } from '#lib/nations.ts';
import { site } from '#lib/site.ts';
import { isOwnStorageImage } from './images.ts';

// Link previews (Open Graph images, 1200×630) for Discord, Bluesky, WhatsApp and co.
// Satori lays the card out as SVG, resvg turns it into a PNG. Both run as WebAssembly, so the
// same code runs locally and in Vercel's functions.

export const WIDTH = 1200;
export const HEIGHT = 630;

const C = {
	background: '#0a0e13',
	card: '#0d1218',
	border: '#1e2731',
	primary: '#4ddfcc',
	foreground: '#eef2f5',
	muted: '#9aa7b4'
};

/** What a preview card shows. */
export interface Card {
	/** "Driver", "Circuit", "Race result" … */
	kind: string;
	/** Small line above the title (e.g. "Level 87 · Legend"). */
	eyebrow?: string | null;
	title: string;
	subtitle?: string | null;
	/** Nation code for a flag before the title. */
	nation?: string | null;
	/** Up to four figures along the bottom. */
	stats?: { label: string; value: string }[];
	/** A picture on the right: a car or track preview (wide) or a championship poster (tall). */
	image?: { url: string; shape: 'wide' | 'poster' } | null;
	/** A big figure in a ring on the right (a driver's level), when there is no image or list. */
	badge?: { value: string; label: string } | null;
	/** A ranked list on the right instead of an image (podium, standings). */
	list?: { place: number; name: string; detail?: string | null }[];
}

// ---- assets, loaded once per server instance ----

let ready: Promise<{ fonts: Parameters<typeof satori>[1]['fonts'] }> | null = null;

async function bytes(url: string): Promise<ArrayBuffer> {
	return read(url).arrayBuffer();
}

function setup() {
	ready ??= (async () => {
		const [resvg, webp, f400, f600, f800, display] = await Promise.all([
			bytes(resvgWasm),
			bytes(webpWasm),
			bytes(saira400),
			bytes(saira600),
			bytes(saira800),
			bytes(raceSport)
		]);
		await Promise.all([
			// resvg can be set up once per process; after a dev server reload it already is.
			initWasm(resvg).catch((e: unknown) => {
				if (!String(e).includes('Already initialized')) throw e;
			}),
			initWebp(new WebAssembly.Module(webp))
		]);
		return {
			fonts: [
				{ name: 'Saira', data: f400, weight: 400 as const, style: 'normal' as const },
				{ name: 'Saira', data: f600, weight: 600 as const, style: 'normal' as const },
				{ name: 'Saira', data: f800, weight: 800 as const, style: 'normal' as const },
				{ name: 'Race Sport', data: display, weight: 400 as const, style: 'normal' as const }
			]
		};
	})().catch((e: unknown) => {
		ready = null;
		throw e;
	});
	return ready;
}

const flags = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/*.svg', {
	query: '?raw',
	import: 'default'
});

function svgData(svg: string): string {
	return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function flagData(code: string | null | undefined): Promise<string | null> {
	const n = nation(code);
	const load = n && flags[`/node_modules/flag-icons/flags/4x3/${n.flag}.svg`];
	return load ? svgData(await load()) : null;
}

/** Our content and poster images only, as a data URL resvg can draw (WebP becomes PNG). */
async function imageData(url: string): Promise<string | null> {
	if (!isOwnStorageImage(url, SUPABASE_URL)) return null;
	try {
		// No redirects: they could lead away from our storage.
		const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
		if (!res.ok) return null;
		const type = res.headers.get('content-type') ?? '';
		if (Number(res.headers.get('content-length') ?? 0) > 8 * 1024 * 1024) return null;
		const buf = await res.arrayBuffer();
		if (buf.byteLength > 8 * 1024 * 1024) return null;
		if (type.includes('webp') || url.endsWith('.webp')) {
			const img = await decodeWebp(buf);
			const png = encodePng({ width: img.width, height: img.height, data: img.data, channels: 4 });
			return `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
		}
		if (/image\/(png|jpeg)/.test(type)) {
			return `data:${type.split(';')[0]};base64,${Buffer.from(buf).toString('base64')}`;
		}
		return null;
	} catch {
		return null;
	}
}

// ---- layout ----

type Style = Record<string, string | number>;
interface Node {
	type: string;
	props: {
		style?: Style;
		children?: Child | Child[];
		src?: string;
		width?: number;
		height?: number;
	};
}
type Child = Node | string | null | false | undefined;

function h(type: string, style: Style, ...children: Child[]): Node {
	const kids = children.filter((c): c is Node | string => !!c);
	// Satori sizes boxes without their padding and border unless told otherwise.
	return {
		type,
		props: { style: { display: 'flex', boxSizing: 'border-box', ...style }, children: kids }
	};
}

function img(src: string, width: number, height: number, style: Style = {}): Node {
	return { type: 'img', props: { src, width, height, style } };
}

function clip(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function titleSize(title: string, narrow: boolean): number {
	const n = title.length * (narrow ? 1.35 : 1);
	return n <= 16 ? 84 : n <= 24 ? 68 : n <= 34 ? 56 : 46;
}

async function layout(card: Card): Promise<Node> {
	const [flag, picture] = await Promise.all([
		flagData(card.nation),
		card.image ? imageData(card.image.url) : null
	]);
	const poster = card.image?.shape === 'poster';
	const side = picture || card.list?.length || card.badge;
	const title = clip(card.title, 48);

	const right = picture
		? img(picture, poster ? 330 : 470, poster ? 466 : 300, {
				objectFit: 'cover',
				borderRadius: 14,
				border: `2px solid ${C.border}`
			})
		: card.list?.length
			? h(
					'div',
					{ flexDirection: 'column', width: 440, gap: 14 },
					...card.list.slice(0, 5).map((r) =>
						h(
							'div',
							{
								alignItems: 'center',
								gap: 18,
								padding: '14px 20px',
								borderRadius: 12,
								background: C.card,
								border: `2px solid ${r.place === 1 ? C.primary : C.border}`
							},
							h(
								'div',
								{
									fontSize: 30,
									fontWeight: 800,
									color: r.place === 1 ? C.primary : C.muted,
									width: 44
								},
								`P${r.place}`
							),
							h(
								'div',
								{ flexDirection: 'column', flex: 1, overflow: 'hidden' },
								h('div', { fontSize: 28, fontWeight: 600 }, clip(r.name, 22)),
								r.detail && h('div', { fontSize: 20, color: C.muted }, clip(r.detail, 30))
							)
						)
					)
				)
			: card.badge
				? h(
						'div',
						{
							flexDirection: 'column',
							alignItems: 'center',
							justifyContent: 'center',
							width: 300,
							height: 300,
							borderRadius: 150,
							border: `10px solid ${C.primary}`,
							background: C.card
						},
						h(
							'div',
							{ fontSize: 22, fontWeight: 600, color: C.muted, letterSpacing: 4 },
							card.badge.label.toUpperCase()
						),
						h('div', { fontSize: 120, fontWeight: 800, lineHeight: 1 }, card.badge.value)
					)
				: null;

	return h(
		'div',
		{
			width: '100%',
			height: '100%',
			flexDirection: 'column',
			background: C.background,
			backgroundImage: `radial-gradient(circle at 90% 0%, rgba(77,223,204,0.16), transparent 55%)`,
			color: C.foreground,
			fontFamily: 'Saira',
			position: 'relative',
			paddingTop: 52,
			paddingLeft: 64,
			paddingRight: 64,
			paddingBottom: 40
		},
		// header: logo + site name, kind on the right
		h(
			'div',
			{ alignItems: 'center', justifyContent: 'space-between' },
			h(
				'div',
				{ alignItems: 'center', gap: 16 },
				img(svgData(logo), 52, 51),
				h(
					'div',
					{ fontFamily: 'Race Sport', fontSize: 26, color: C.primary, letterSpacing: 1 },
					site.name.toUpperCase()
				)
			),
			h(
				'div',
				{ fontSize: 22, fontWeight: 600, color: C.muted, letterSpacing: 4 },
				card.kind.toUpperCase()
			)
		),
		// body
		h(
			'div',
			{ flex: 1, alignItems: 'center', gap: 48, marginTop: 8 },
			h(
				'div',
				{ flex: 1, flexDirection: 'column', justifyContent: 'center' },
				card.eyebrow &&
					h(
						'div',
						{ fontSize: 28, fontWeight: 600, color: C.primary, marginBottom: 6 },
						clip(card.eyebrow, 50)
					),
				h(
					'div',
					{ alignItems: 'center', gap: 22 },
					flag && img(flag, 64, 48, { borderRadius: 6 }),
					h(
						'div',
						{
							fontSize: titleSize(title, !!side),
							fontWeight: 800,
							lineHeight: 1.05,
							letterSpacing: -1
						},
						title
					)
				),
				card.subtitle &&
					h(
						'div',
						{ fontSize: 30, color: C.muted, marginTop: 12 },
						clip(card.subtitle, side ? 48 : 70)
					),
				!!card.stats?.length &&
					h(
						'div',
						{ gap: 44, marginTop: 40 },
						...card.stats.slice(0, side ? 3 : 4).map((s) =>
							h(
								'div',
								{ flexDirection: 'column' },
								h('div', { fontSize: 50, fontWeight: 800, lineHeight: 1 }, s.value),
								h(
									'div',
									{
										fontSize: 20,
										fontWeight: 600,
										color: C.muted,
										letterSpacing: 2,
										marginTop: 6
									},
									s.label.toUpperCase()
								)
							)
						)
					)
			),
			right
		),
		// accent bar along the bottom
		h('div', {
			position: 'absolute',
			left: 0,
			bottom: 0,
			width: WIDTH,
			height: 10,
			background: C.primary
		})
	);
}

/** The card as a PNG. */
export async function renderCard(card: Card): Promise<Uint8Array> {
	const { fonts } = await setup();
	const svg = await satori((await layout(card)) as Parameters<typeof satori>[0], {
		width: WIDTH,
		height: HEIGHT,
		fonts
	});
	return new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render().asPng();
}

/** A PNG response, cached by the CDN for a day (the page links it with a version). */
export async function cardResponse(card: Card | null): Promise<Response> {
	if (!card) return new Response('Not found', { status: 404 });
	const png = await renderCard(card);
	return new Response(png as BodyInit, {
		headers: {
			'content-type': 'image/png',
			'cache-control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
		}
	});
}
