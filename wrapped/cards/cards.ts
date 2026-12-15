import { lapTime } from '../../src/lib/format.ts';
import { levelTitle, XP_SOURCES, type XpSource } from '../../src/lib/levels.ts';
import type { Comparison, Personality } from '../community.ts';
import type { WrappedConfig } from '../config.ts';
import type { DiscordStats, RacingStats, RatingStats, TrackRef, XpStats } from '../stats.ts';
import {
	arrow,
	bolt,
	burst,
	crown,
	defs,
	drips,
	scribble,
	scribbleBehind,
	seedOf,
	sparkle,
	speed,
	wings
} from './doodles.ts';

export interface WrappedData {
	cfg: WrappedConfig;
	racing: RacingStats;
	rating: RatingStats | null;
	discord: DiscordStats | null;
	community: { comparisons: Comparison[]; personality: Personality } | null;
	xp: XpStats | null;
}

export interface Card {
	slug: string;
	width: number;
	height: number;
	html: string;
}

const STORY = { width: 1080, height: 1920 };
const SHARE = { width: 1200, height: 630 };

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
const DAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];

export function esc(s: string | number | null | undefined): string {
	return String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
const n = (v: number) => v.toLocaleString('en-GB');
const hours = (ms: number) => {
	const h = ms / 3_600_000;
	return h >= 100 ? n(Math.round(h)) : h.toFixed(1);
};
const trackName = (t: TrackRef) => `${t.name}${t.year ? ` ${t.year}` : ''}`;
const channelName = (c: string) => c.replace(/^[^\p{L}\p{N}]+-?/u, '');
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;
const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;

const assets = new URL('../assets/', import.meta.url);
const themeUrl = new URL('./theme.css', import.meta.url).href;
const logoUrl = new URL('syndicate-logo.svg', assets).href;

/** In-page helper: shrink [data-fit] text until it fits its box. */
const fitScript = `<script>
	for (const el of document.querySelectorAll('[data-fit]')) {
		// Measure the text itself, not the (full-width) box it sits in.
		el.style.width = 'max-content';
		el.style.maxWidth = 'none';
		const max = Number(el.dataset.fit) || el.parentElement.clientWidth;
		let size = parseFloat(getComputedStyle(el).fontSize);
		while (el.getBoundingClientRect().width > max && size > 12) { size -= 2; el.style.fontSize = size + 'px'; }
	}
	document.body.dataset.ready = '1';
</script>`;

function page(opts: {
	accent: string;
	accent2: string;
	width: number;
	height: number;
	body: string;
}): string {
	return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${themeUrl}">
<style>:root{--w:${opts.width}px;--h:${opts.height}px;--accent:var(--${opts.accent});--accent-2:var(--${opts.accent2})}</style>
</head><body>${defs}<div class="card">${opts.body}</div>${fitScript}</body></html>`;
}

function story(
	d: WrappedData,
	i: number,
	total: number,
	accent: string,
	accent2: string,
	body: string,
	extras = ''
): string {
	return page({
		accent,
		accent2,
		...STORY,
		body: `${extras}
		<div class="frame">
			<div class="topbar">
				<div class="brand"><img src="${logoUrl}" alt="">Syndicate<span style="color:var(--accent)">Wrapped</span></div>
				<div class="page">${i}/${total}</div>
			</div>
			<div class="content">${body}</div>
			<div class="footer"><span class="who" data-fit="640">${esc(d.racing.name)}</span><span>${d.cfg.year}</span></div>
		</div>`
	});
}

type Slide = {
	slug: string;
	accent: string;
	accent2: string;
	body: (d: WrappedData) => string;
	extras?: (d: WrappedData) => string;
};

const slides: Slide[] = [
	{
		slug: 'intro',
		accent: 'pink',
		accent2: 'cyan',
		extras: () => `
			<img src="${logoUrl}" alt="" style="position:absolute;right:-220px;top:520px;width:980px;opacity:.07;transform:rotate(-12deg)">
			<div class="halftone" style="right:-200px;top:-160px;--at:70% 30%"></div>
			<div class="spray" style="width:620px;height:620px;left:-260px;bottom:120px"></div>
			${sparkle({ x: 840, y: 300, w: 90, color: 'var(--cyan)' })}
			${sparkle({ x: 120, y: 1290, w: 56, color: 'var(--yellow)', rotate: 20 })}
			${drips({ x: 84, y: 1050, w: 560, color: 'var(--pink)' })}`,
		body: (d) => `
			<div class="kicker">Your ${d.cfg.year} on track</div>
			<div>
				<div class="huge" style="font-size:250px">Wrapped</div>
				<div class="huge outline" style="font-size:330px;margin-top:24px">${d.cfg.year}</div>
			</div>
			<div style="height:150px"></div>
			<div style="position:relative;isolation:isolate;align-self:flex-start;transform:rotate(-6deg);transform-origin:left">
				${scribbleBehind(seedOf(`${d.racing.guid}:intro`), 'var(--accent)', 80, -40)}
				<div class="tag" data-fit="860" style="font-size:132px;position:relative">${esc(d.racing.name)}</div>
			</div>
			<p class="lead" style="margin-top:40px"><b>${plural(d.racing.sessions, 'session')}</b> · <b>${plural(d.racing.daysOnTrack, 'day')}</b> at the track · 1 Jan – ${esc(untilLabel(d.cfg))}</p>`
	},
	{
		slug: 'grind',
		accent: 'lime',
		accent2: 'pink',
		extras: () => `
			<div class="halftone" style="left:-240px;top:160px;--at:10% 20%"></div>
			<div class="spray" style="width:520px;height:520px;right:-200px;top:420px"></div>
			${speed({ x: 600, y: 600, w: 380, color: 'var(--lime)', opacity: 0.9 })}
			${sparkle({ x: 880, y: 1180, w: 70, color: 'var(--pink)' })}`,
		body: (d) => {
			const max = Math.max(1, ...d.racing.months);
			const bars = d.racing.months
				.map(
					(v, i) =>
						`<div class="bar${i + 1 === d.racing.busiestMonth ? ' top' : ''}"><div class="fill" style="height:${Math.max(2, (v / max) * 100)}%"></div><span class="m">${MONTHS[i]![0]}</span></div>`
				)
				.join('');
			return `
			<div class="kicker">You put in the work</div>
			<div>
				<div class="huge" data-fit="900">${n(d.racing.laps)}</div>
				<div class="unit">laps driven</div>
			</div>
			<div class="stickers">
				<div class="sticker tape" style="--r:-3deg"><span class="v">${hours(d.racing.msOnTrack)} h</span><span class="l">on track</span></div>
				<div class="sticker neon" style="--r:2deg"><span class="v">#${d.racing.lapsRank}</span><span class="l">of ${d.racing.drivers} drivers for laps</span></div>
				<div class="sticker dark" style="--r:-1deg"><span class="v sm">${d.racing.tracks} tracks · ${d.racing.cars} cars</span><span class="l">${Math.round((d.racing.cleanLaps / Math.max(1, d.racing.laps)) * 100)}% clean laps</span></div>
				${d.racing.km > 0 ? `<div class="sticker" style="--r:1.5deg"><span class="v">${n(d.racing.km)} km</span><span class="l">${distanceLabel(d.racing.km)}</span></div>` : ''}
			</div>
			<div>
				<p class="lead" style="margin-bottom:26px">Busiest month: <span class="hl">${d.racing.busiestMonth ? MONTHS[d.racing.busiestMonth - 1] : '–'}</span></p>
				<div class="bars">${bars}</div>
			</div>`;
		}
	},
	{
		slug: 'results',
		accent: 'orange',
		accent2: 'yellow',
		extras: (d) => `
			<div class="halftone" style="right:-260px;bottom:200px;--at:80% 80%;--dot:var(--yellow)"></div>
			<div class="spray" style="width:560px;height:560px;left:-240px;top:260px"></div>
			${burst({ x: -60, y: 520, w: 620, color: 'var(--orange)', opacity: 0.85, rotate: 8 })}
			${d.racing.wins > 0 || d.racing.podiums > 0 ? crown({ x: 360, y: 560, w: 200, color: 'var(--yellow)', rotate: 18 }) : ''}
			${sparkle({ x: 860, y: 560, w: 80, color: 'var(--yellow)' })}
			${speed({ x: 620, y: 760, w: 340, color: 'var(--orange)' })}`,
		body: (d) => {
			const r = d.racing;
			const headline =
				r.wins > 0
					? { v: r.wins, l: r.wins === 1 ? 'win' : 'wins' }
					: r.podiums > 0
						? { v: r.podiums, l: r.podiums === 1 ? 'podium' : 'podiums' }
						: { v: r.races, l: r.races === 1 ? 'race' : 'races' };
			const tiles = [
				r.wins > 0
					? `<div class="sticker" style="--r:-2deg"><span class="v">${r.podiums}</span><span class="l">podiums</span></div>`
					: r.bestFinish
						? `<div class="sticker" style="--r:-2deg"><span class="v">P${r.bestFinish}</span><span class="l">best finish</span></div>`
						: '',
				`<div class="sticker neon" style="--r:2deg"><span class="v">${r.races}</span><span class="l">races started</span></div>`,
				r.poles > 0
					? `<div class="sticker dark" style="--r:-1deg"><span class="v">${r.poles}</span><span class="l">${r.poles === 1 ? 'pole' : 'poles'}</span></div>`
					: '',
				r.fastestRaceLaps > 0
					? `<div class="sticker" style="--r:3deg"><span class="v">${r.fastestRaceLaps}</span><span class="l">fastest race laps</span></div>`
					: '',
				r.avgFinish
					? `<div class="sticker dark" style="--r:2deg"><span class="v">${r.avgFinish.toFixed(1)}</span><span class="l">average finish</span></div>`
					: ''
			].join('');
			const comeback = r.comeback
				? `<div class="sticker tape" style="--r:-1.5deg;align-self:flex-start"><span class="l">Biggest comeback</span><span class="v">P${r.comeback.grid} → P${r.comeback.position}</span><span class="s">+${plural(r.comeback.gain, 'place')} · ${esc(trackName(r.comeback.track))} · ${esc(r.comeback.date)}</span></div>`
				: '';
			return `
			<div class="kicker">Race results</div>
			<div>
				<div class="huge">${headline.v}</div>
				<div class="unit">${headline.l}</div>
			</div>
			<div class="stickers">${tiles}</div>
			${comeback}`;
		}
	},
	{
		slug: 'favourites',
		accent: 'cyan',
		accent2: 'violet',
		extras: () => `
			<div class="halftone" style="left:-220px;bottom:180px;--at:10% 90%"></div>
			<div class="spray" style="width:600px;height:600px;right:-260px;top:200px;--c:var(--violet)"></div>
			${sparkle({ x: 870, y: 420, w: 64, color: 'var(--violet)' })}
			${sparkle({ x: 120, y: 1520, w: 48, color: 'var(--cyan)', rotate: 20 })}`,
		body: (d) => {
			const r = d.racing;
			return `
			<div class="kicker">Your home turf</div>
			${
				r.topTrack
					? `<div>
					<div class="headline" data-fit="900" style="font-size:150px">${esc(r.topTrack.name)}</div>
					${r.topTrack.year || r.topTrack.layout ? `<div class="unit">${esc([r.topTrack.year, r.topTrack.layout].filter(Boolean).join(' · '))}</div>` : ''}
					<div style="position:relative;height:40px">${scribble({ x: -20, y: 0, w: 520, color: 'var(--accent)', opacity: 0.9, seed: seedOf(`${d.racing.guid}:favourites`) })}</div>
					<p class="lead" style="margin-top:24px"><b>${n(r.topTrack.laps)}</b> laps here, more than anywhere else</p>
				</div>`
					: ''
			}
			<div class="stickers">
				${r.topCar ? `<div class="sticker tape" style="--r:-2deg"><span class="l">Weapon of choice</span><span class="v sm" data-fit="760">${esc(r.topCar.name)}</span><span class="s">${n(r.topCar.laps)} laps</span></div>` : ''}
				${r.topServer ? `<div class="sticker dark" style="--r:1.5deg"><span class="l">Home server</span><span class="v sm" data-fit="760">${esc(r.topServer.name)}</span><span class="s">${plural(r.topServer.sessions, 'session')}</span></div>` : ''}
			</div>
			${
				r.teams.length
					? `<div><p class="lead" style="margin-bottom:18px">Raced for</p><div class="chips">${r.teams
							.slice(0, 6)
							.map((t, i) => `<span class="chip${i === 0 ? ' on' : ''}">${esc(t)}</span>`)
							.join('')}</div></div>`
					: ''
			}`;
		}
	},
	{
		slug: 'rival',
		accent: 'violet',
		accent2: 'pink',
		extras: () => `
			<div class="halftone" style="right:-240px;top:300px;--at:90% 30%;--dot:var(--pink)"></div>
			<div class="spray" style="width:560px;height:560px;left:-260px;top:700px;--c:var(--pink)"></div>
			${bolt({ x: 880, y: 250, w: 100, color: 'var(--pink)', rotate: 14 })}
			${sparkle({ x: 120, y: 330, w: 60, color: 'var(--violet)' })}`,
		body: (d) => {
			const r = d.racing;
			const rival = r.rival;
			const me = esc(d.racing.name);
			const vs = (left: number, right: number, rightName: string) => `
				<div class="vs">
					<div class="side"><span class="n" style="color:var(--accent)">${left}</span><span class="who" data-fit="330">${me}</span></div>
					<span class="x">VS</span>
					<div class="side right"><span class="n">${right}</span><span class="who" data-fit="330">${rightName}</span></div>
				</div>`;
			const magnetSticker = r.contactMagnet
				? `<div class="sticker neon" style="--r:-1deg"><span class="l">Bumped into most</span><span class="v sm" data-fit="700">${esc(r.contactMagnet.name)} ×${r.contactMagnet.count}</span></div>`
				: '';
			const nightOwl = r.latestStart
				? `<div class="sticker tape" style="--r:1.5deg"><span class="l">Night owl</span><span class="v sm">${esc(r.latestStart)}</span><span class="s">latest session start</span></div>`
				: '';
			const carSticker = `<div class="sticker" style="--r:-2deg"><span class="v">${n(r.carContacts)}</span><span class="l">${r.carContacts === 0 ? 'car contacts · spotless' : 'car contacts'}</span></div>`;
			const envSticker = `<div class="sticker dark" style="--r:2deg"><span class="v">${n(r.envContacts)}</span><span class="l">hits on walls &amp; scenery</span></div>`;

			// Who to put up against the driver: a real race rival, else whoever they hit most, else the wall.
			let hero: string;
			let stickers: string;
			if (rival) {
				hero = `<div>
					<div class="headline" data-fit="900" style="font-size:150px">${esc(rival.name)}</div>
					<p class="lead" style="margin-top:28px">You finished <span class="hl">right next to each other ${plural(rival.adjacent, 'time')}</span> in ${plural(rival.together, 'race')} together.</p>
				</div>${vs(rival.ahead, rival.together - rival.ahead, esc(rival.name))}`;
				stickers = carSticker + envSticker + magnetSticker + nightOwl;
			} else if (r.contactMagnet) {
				hero = `<div>
					<div class="headline" data-fit="900" style="font-size:150px">${esc(r.contactMagnet.name)}</div>
					<p class="lead" style="margin-top:28px">No race rival this year, but on track you two kept finding each other: <span class="hl">${plural(r.contactMagnet.count, 'contact')}</span>.</p>
				</div>`;
				stickers = carSticker + envSticker + nightOwl;
			} else if (r.envContacts > 0) {
				hero = `<div>
					<div class="headline" data-fit="900" style="font-size:190px">The Wall</div>
					<p class="lead" style="margin-top:28px">Not one car laid a finger on you. Your fiercest opponent never moved an inch: <span class="hl">${plural(r.envContacts, 'hit')} on walls &amp; scenery</span>.</p>
				</div>${vs(0, r.envContacts, 'The Wall')}`;
				stickers = nightOwl;
			} else {
				hero = `<div>
					<div class="headline" data-fit="900" style="font-size:190px">Untouchable</div>
					<p class="lead" style="margin-top:28px"><span class="hl">Zero contacts all year.</span> No car, no wall, no gravel trap. Nobody even came close enough to be your nemesis.</p>
				</div>`;
				stickers = nightOwl;
			}
			return `
			<div class="kicker">${rival || r.contactMagnet || r.envContacts > 0 ? 'Your nemesis' : 'Your nemesis is…'}</div>
			${hero}
			<div class="stickers">${stickers}</div>`;
		}
	},
	{
		slug: 'level-up',
		accent: 'yellow',
		accent2: 'orange',
		extras: () => `
			<div class="halftone" style="left:-200px;top:200px;--at:10% 10%;--dot:var(--orange)"></div>
			<div class="spray" style="width:520px;height:520px;right:-220px;bottom:300px;--c:var(--orange)"></div>
			${arrow({ x: 700, y: 400, w: 260, color: 'var(--yellow)', rotate: -8 })}`,
		body: (d) => {
			const r = d.racing;
			const g = d.rating;
			const imp = r.improved;
			return `
			<div class="kicker">Level up</div>
			${
				imp
					? `<div>
					<div class="huge" style="font-size:220px">−${(Math.round((imp.firstMs - imp.bestMs) / 100) / 10).toFixed(1)}<span style="font-size:.42em;margin-left:14px">sec</span></div>
					<p class="lead" style="margin-top:24px">found at <b>${esc(trackName(imp.track))}${imp.track.layout ? ` ${esc(imp.track.layout)}` : ''}</b> in the ${esc(imp.car)}: <span class="hl">${lapTime(imp.firstMs)} → ${lapTime(imp.bestMs)}</span></p>
				</div>`
					: ''
			}
			${g && g.eloPath.length > 1 ? eloChart(g) : ''}
			<div class="stickers">
				${g?.license ? `<div class="sticker" style="--r:-2deg"><span class="l">Licence</span><span class="v sm">${esc(g.license)}${g.safetyRating ? ` · SR ${esc(g.safetyRating)}` : ''}</span>${g.elo ? `<span class="s">Elo ${n(g.elo)}</span>` : ''}</div>` : ''}
				${g && g.achievements > 0 ? `<div class="sticker neon" style="--r:2deg"><span class="v">${g.achievements}</span><span class="l">achievements unlocked</span></div>` : ''}
				${g?.rarest ? `<div class="sticker dark tape" style="--r:-1deg"><span class="l">Rarest unlock</span><span class="v sm" data-fit="760">${esc(g.rarest.name)}</span><span class="s">only ${g.rarest.holders} of ${g.rarest.of} drivers have it</span></div>` : ''}
			</div>`;
		}
	},
	{
		slug: 'xp',
		accent: 'cyan',
		accent2: 'lime',
		extras: () => `
			<div class="halftone" style="right:-240px;top:260px;--at:80% 20%;--dot:var(--lime)"></div>
			<div class="spray" style="width:560px;height:560px;left:-240px;bottom:260px;--c:var(--lime)"></div>
			${arrow({ x: 720, y: 760, w: 240, color: 'var(--cyan)', rotate: -18 })}
			${sparkle({ x: 120, y: 520, w: 70, color: 'var(--lime)' })}
			${sparkle({ x: 880, y: 1240, w: 54, color: 'var(--cyan)', rotate: 15 })}`,
		body: (d) => {
			const x = d.xp!;
			const gained = x.levelAfter - x.levelBefore;
			const sources = x.bySource
				.slice(0, 3)
				.map((s) => `${XP_SOURCES[s.source as XpSource] ?? s.source} ${n(s.xp)}`)
				.join(' · ');
			return `
			<div class="kicker">Experience</div>
			<div>
				<div class="huge" data-fit="900">+${n(x.earned)}</div>
				<div class="unit">XP earned</div>
			</div>
			<div style="position:relative;isolation:isolate;align-self:flex-start;transform:rotate(-5deg);transform-origin:left">
				${scribbleBehind(seedOf(`${d.racing.guid}:xp`), 'var(--accent)', 70, -30)}
				<div class="tag" data-fit="860" style="font-size:150px;position:relative">Level ${x.levelAfter}</div>
			</div>
			<p class="lead">${
				gained > 0
					? `up from level <b>${x.levelBefore}</b>: <span class="hl">${plural(gained, 'level')} gained</span>`
					: `still level <b>${x.levelAfter}</b>`
			} · ${esc(levelTitle(x.levelAfter))}</p>
			<div class="stickers">
				<div class="sticker neon" style="--r:2deg"><span class="v">#${x.rank}</span><span class="l">of ${x.drivers} drivers for XP</span></div>
				${x.best ? `<div class="sticker tape" style="--r:-2deg"><span class="l">Biggest haul</span><span class="v sm">+${n(x.best.xp)} XP</span><span class="s" data-fit="760">${esc(x.best.label)}</span></div>` : ''}
				<div class="sticker dark" style="--r:-1deg"><span class="l">Where it came from</span><span class="v sm" data-fit="760">${esc(sources)}</span></div>
			</div>`;
		}
	},
	{
		slug: 'community',
		accent: 'cyan',
		accent2: 'orange',
		extras: () => `
			<div class="halftone" style="right:-240px;top:140px;--at:90% 10%;--dot:var(--orange)"></div>
			<div class="spray" style="width:560px;height:560px;left:-260px;bottom:320px;--c:var(--orange)"></div>
			${sparkle({ x: 880, y: 300, w: 72, color: 'var(--orange)' })}`,
		body: (d) => {
			const rows = d.community!.comparisons.map((c) => ({
				label: c.label,
				top: c.standing.top,
				score: c.standing.score,
				foot: `You <b>${esc(c.display)}</b> · community average ${esc(c.average)}`
			}));
			if (d.discord) {
				const s = d.discord;
				rows.push({
					label: 'Discord messages',
					top: Math.max(1, Math.ceil((s.rank / s.members) * 100)),
					score: s.members > 1 ? 1 - (s.rank - 1) / (s.members - 1) : 1,
					foot: `You <b>${n(s.messages)}</b> · #${s.rank} of ${n(s.members)} members`
				});
			}
			const best = rows.reduce((a, b) => (b.top < a.top ? b : a), rows[0]!);
			return `
			<div class="kicker">You vs the community</div>
			<div>
				<div class="huge" style="font-size:180px">Top ${best.top}%</div>
				<div class="unit">${esc(best.label)}</div>
			</div>
			<div class="ranks">${rows
				.map(
					(r) => `<div>
					<div class="rank-head"><span class="rank-label">${esc(r.label)}</span><span class="rank-top">Top ${r.top}%</span></div>
					<div class="rank-bar${r === best ? ' best' : ''}"><div class="fill" style="width:${Math.max(3, r.score * 100).toFixed(1)}%"></div></div>
					<div class="rank-foot">${r.foot}</div>
				</div>`
				)
				.join('')}</div>`;
		}
	},
	{
		slug: 'discord',
		accent: 'pink',
		accent2: 'violet',
		extras: () => `
			<div class="halftone" style="right:-220px;top:180px;--at:90% 10%;--dot:var(--violet)"></div>
			<div class="spray" style="width:620px;height:620px;left:-260px;bottom:240px;--c:var(--violet)"></div>
			${sparkle({ x: 860, y: 640, w: 80, color: 'var(--cyan)' })}
			${drips({ x: 600, y: 300, w: 380, color: 'var(--violet)', opacity: 0.8 })}`,
		body: (d) => {
			const s = d.discord!;
			const emoji = s.emojis
				.map((e) =>
					e.customId
						? `<img src="https://cdn.discordapp.com/emojis/${encodeURIComponent(e.customId)}.png" alt="" style="height:96px;vertical-align:middle">`
						: `<span class="emoji">${esc(e.emoji)}</span>`
				)
				.join(' ');
			return `
			<div class="kicker">Off track</div>
			<div>
				<div class="huge" data-fit="900">${n(s.messages)}</div>
				<div class="unit">Discord messages</div>
			</div>
			<p class="lead">That's <span class="hl">#${s.rank}</span> of ${n(s.members)} members. Active on <b>${s.activeDays} days</b>, longest streak <b>${plural(s.longestStreak, 'day')}</b>.</p>
			<div class="stickers">
				${s.topChannel ? `<div class="sticker tape" style="--r:-2deg"><span class="l">Your channel</span><span class="v sm" data-fit="760">#${esc(channelName(s.topChannel.name))}</span><span class="s">${n(s.topChannel.messages)} messages</span></div>` : ''}
				${emoji ? `<div class="sticker dark" style="--r:2deg"><span class="l">Go-to reactions</span><span class="v" style="font-size:96px">${emoji}</span></div>` : ''}
				${s.activeHour !== null ? `<div class="sticker neon" style="--r:-1deg"><span class="l">Peak hour</span><span class="v sm">${hourLabel(s.activeHour)}</span>${s.activeWeekday ? `<span class="s">mostly on ${DAYS[s.activeWeekday - 1]}</span>` : ''}</div>` : ''}
				<div class="sticker" style="--r:1.5deg"><span class="v sm">${n(s.reactionsReceived)}</span><span class="l">reactions received</span></div>
			</div>`;
		}
	},
	{
		slug: 'social',
		accent: 'violet',
		accent2: 'lime',
		extras: () => `
			<div class="halftone" style="left:-220px;top:120px;--at:10% 20%;--dot:var(--lime)"></div>
			<div class="spray" style="width:600px;height:600px;right:-260px;top:620px;--c:var(--lime)"></div>
			${arrow({ x: 640, y: 330, w: 280, color: 'var(--lime)', rotate: 12 })}
			${sparkle({ x: 120, y: 1520, w: 54, color: 'var(--violet)', rotate: 15 })}`,
		body: (d) => {
			const s = d.discord!;
			const max = Math.max(1, ...s.hours);
			const peak = s.hours.indexOf(max);
			const bars = s.hours
				.map(
					(v, h) =>
						`<div class="bar${h === peak ? ' top' : ''}"><div class="fill" style="height:${Math.max(2, (v / max) * 100)}%"></div><span class="m">${h % 6 === 0 ? String(h).padStart(2, '0') : '&nbsp;'}</span></div>`
				)
				.join('');
			const pages = Math.max(1, Math.round(s.words / 250));
			return `
			<div class="kicker">The social club</div>
			${
				s.duo
					? `<div>
					<p class="lead" style="margin-bottom:14px">Your Discord duo</p>
					<div class="headline" data-fit="900" style="font-size:150px">${esc(s.duo.name)}</div>
					<p class="lead" style="margin-top:28px"><span class="hl">${n(s.duo.sent + s.duo.received)} replies</span> back and forth: you answered ${n(s.duo.sent)} times, they answered you ${n(s.duo.received)}.</p>
				</div>`
					: ''
			}
			<div>
				<p class="lead" style="margin-bottom:22px">When you're online: peak at <span class="hl">${hourLabel(peak)}</span></p>
				<div class="bars" style="grid-template-columns:repeat(24,1fr);gap:7px;height:220px">${bars}</div>
			</div>
			<div class="stickers">
				${s.mostReacted ? `<div class="sticker tape" style="--r:-2deg"><span class="l">Most reacted message</span><span class="v sm">${n(s.mostReacted.reactions)} reactions</span><span class="s" data-fit="560">${esc(s.mostReacted.date)} · #${esc(channelName(s.mostReacted.channel))}</span></div>` : ''}
				<div class="sticker neon" style="--r:2deg"><span class="v">${n(s.mentions)}</span><span class="l">times you got pinged</span></div>
				<div class="sticker dark" style="--r:-1deg"><span class="v sm">${n(s.words)} words</span><span class="l">≈ a ${n(pages)}-page book</span></div>
				${s.busiestDay ? `<div class="sticker" style="--r:1.5deg"><span class="l">Busiest day</span><span class="v sm">${esc(s.busiestDay.date)}</span><span class="s">${n(s.busiestDay.messages)} messages</span></div>` : ''}
			</div>`;
		}
	},
	{
		slug: 'personality',
		accent: 'yellow',
		accent2: 'pink',
		extras: () => `
			<div class="halftone" style="left:-240px;top:180px;--at:10% 20%;--dot:var(--pink)"></div>
			<div class="spray" style="width:640px;height:640px;right:-280px;top:520px;--c:var(--pink)"></div>
			${burst({ x: 470, y: 330, w: 560, color: 'var(--pink)', opacity: 0.9, rotate: -6 })}
			${crown({ x: 120, y: 470, w: 200, color: 'var(--yellow)', rotate: -12 })}
			${sparkle({ x: 880, y: 1560, w: 60, color: 'var(--yellow)', rotate: 20 })}
			${sparkle({ x: 900, y: 1300, w: 44, color: 'var(--white)' })}`,
		body: (d) => {
			const p = d.community!.personality;
			const [first, ...rest] = p.title.split(' ');
			return `
			<div class="kicker">Your racing personality</div>
			<div style="height:60px"></div>
			<div>
				${rest.length ? `<div class="headline" style="font-size:120px">${esc(first)}</div>` : ''}
				<div class="huge" data-fit="900" style="font-size:250px">${esc(rest.length ? rest.join(' ') : first)}</div>
			</div>
			<div style="position:relative;height:40px">${scribble({ x: -20, y: 0, w: 560, color: 'var(--accent)', seed: seedOf(`${d.racing.guid}:personality`) })}</div>
			<p class="lead" style="font-size:46px">${esc(p.tagline)}</p>
			<div class="stickers">
				<div class="sticker neon tape" style="--r:-2deg"><span class="l">Why</span><span class="v sm" data-fit="760">${esc(p.reason)}</span></div>
			</div>
			${p.also.length ? `<div><p class="lead" style="margin-bottom:18px">Also a bit of</p><div class="chips">${p.also.map((a) => `<span class="chip">${esc(a)}</span>`).join('')}</div></div>` : ''}`;
		}
	},
	{
		slug: 'summary',
		accent: 'lime',
		accent2: 'pink',
		extras: () => `
			<div class="halftone" style="left:-200px;top:-100px;--at:20% 20%;--dot:var(--pink)"></div>
			<div class="spray" style="width:640px;height:640px;right:-280px;bottom:200px"></div>
			<img src="${logoUrl}" alt="" style="position:absolute;left:50%;top:330px;width:300px;transform:translateX(-50%) rotate(-8deg);filter:drop-shadow(0 0 40px color-mix(in oklab, var(--lime) 50%, transparent))">
			${wings({ x: 190, y: 400, w: 700, color: 'var(--lime)' })}`,
		body: (d) => {
			const r = d.racing;
			const items: [string, string][] = [
				[n(r.laps), 'laps'],
				[`${hours(r.msOnTrack)} h`, 'on track'],
				[String(r.races), 'races'],
				[String(r.wins > 0 ? r.wins : r.podiums), r.wins > 0 ? 'wins' : 'podiums'],
				[r.topTrack ? esc(r.topTrack.name) : '–', 'top track'],
				d.discord
					? [n(d.discord.messages), 'messages']
					: r.km > 0
						? [`${n(r.km)} km`, 'driven']
						: [String(r.tracks), 'tracks']
			];
			return `
			<div style="height:420px"></div>
			<div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px">
				<div class="tag" data-fit="900" style="font-size:120px;transform:rotate(-5deg)">${esc(r.name)}</div>
				<div class="unit">Wrapped ${d.cfg.year}</div>
			</div>
			<div style="display:grid;grid-template-columns:1fr 1fr;gap:34px 30px">
				${items
					.map(
						([v, l], i) =>
							`<div class="sticker${i % 3 === 1 ? ' neon' : i % 3 === 2 ? ' dark' : ''}" style="--r:${i % 2 ? 1.5 : -1.5}deg;width:100%"><span class="v sm" data-fit="400">${v}</span><span class="l">${l}</span></div>`
					)
					.join('')}
			</div>`;
		}
	}
];

const NORDSCHLEIFE_KM = 20.832;
const EARTH_KM = 40075;

/** Something to picture the distance by: laps of the Nordschleife, or trips around the Earth. */
export function distanceLabel(km: number): string {
	if (km >= EARTH_KM) return `${(km / EARTH_KM).toFixed(1)}× around the Earth`;
	if (km >= EARTH_KM / 10)
		return `${Math.round((km / EARTH_KM) * 100)}% of the way around the Earth`;
	const laps = Math.round(km / NORDSCHLEIFE_KM);
	return laps >= 2 ? `driven · ${n(laps)} laps of the Nordschleife` : 'driven';
}

function eloChart(g: RatingStats): string {
	const path = [0, ...g.eloPath];
	const w = 900;
	const h = 260;
	const lo = Math.min(0, ...path);
	const hi = Math.max(0, ...path);
	const span = Math.max(1, hi - lo);
	const x = (i: number) => (i / (path.length - 1)) * w;
	const y = (v: number) => h - ((v - lo) / span) * h;
	const pts = path.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
	const end = path.at(-1)!;
	return `<div>
		<p class="lead" style="margin-bottom:18px">Elo this year: <span class="hl">${end > 0 ? '+' : ''}${g.eloChange.toFixed(1)}</span></p>
		<svg class="spark" viewBox="-10 -20 ${w + 20} ${h + 40}">
			<line x1="0" x2="${w}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-dasharray="10 12"/>
			<polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="16" stroke-linejoin="round" stroke-linecap="round" opacity=".35" filter="url(#spray)"/>
			<polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
			<circle cx="${x(path.length - 1)}" cy="${y(end)}" r="14" fill="var(--accent)" stroke="var(--ink)" stroke-width="5"/>
		</svg>
	</div>`;
}

function untilLabel(cfg: WrappedConfig): string {
	const last = new Date(`${cfg.until}T00:00:00Z`);
	last.setUTCDate(last.getUTCDate() - 1);
	return last.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function share(d: WrappedData): string {
	const r = d.racing;
	return page({
		accent: 'pink',
		accent2: 'lime',
		...SHARE,
		body: `
		<div class="halftone" style="right:-260px;top:-300px;--at:80% 30%"></div>
		<div class="spray" style="width:420px;height:420px;left:-160px;bottom:-200px;--c:var(--lime)"></div>
		<img src="${logoUrl}" alt="" style="position:absolute;right:56px;top:56px;width:150px">
		<div style="position:absolute;inset:56px 64px;display:flex;flex-direction:column;justify-content:space-between">
			<div class="kicker" style="font-size:40px">Syndicate Wrapped ${d.cfg.year}</div>
			<div class="tag" data-fit="820" style="font-size:110px;transform:rotate(-4deg);transform-origin:left">${esc(r.name)}</div>
			<div class="stickers" style="gap:22px">
				<div class="sticker" style="--r:-2deg;padding:16px 22px"><span class="v sm">${n(r.laps)}</span><span class="l">laps</span></div>
				<div class="sticker neon" style="--r:1.5deg;padding:16px 22px"><span class="v sm">${r.races}</span><span class="l">races</span></div>
				<div class="sticker dark" style="--r:-1deg;padding:16px 22px"><span class="v sm">${r.wins > 0 ? r.wins : r.podiums}</span><span class="l">${r.wins > 0 ? 'wins' : 'podiums'}</span></div>
				${d.discord ? `<div class="sticker" style="--r:2deg;padding:16px 22px"><span class="v sm">${n(d.discord.messages)}</span><span class="l">messages</span></div>` : ''}
			</div>
		</div>`
	});
}

/** All cards for one driver, in order. Slides without data are skipped. */
export function buildCards(d: WrappedData): Card[] {
	const needs: Record<string, boolean> = {
		discord: d.discord !== null,
		social: d.discord !== null,
		community: d.community !== null,
		personality: d.community !== null,
		xp: d.xp !== null
	};
	const active = slides.filter((s) => needs[s.slug] ?? true);
	const cards = active.map((s, i) => ({
		slug: `${String(i + 1).padStart(2, '0')}-${s.slug}`,
		...STORY,
		html: story(d, i + 1, active.length, s.accent, s.accent2, s.body(d), s.extras?.(d) ?? '')
	}));
	cards.push({ slug: 'share', ...SHARE, html: share(d) });
	return cards;
}
