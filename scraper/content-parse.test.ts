import { describe, expect, it } from 'vitest';
import {
	classifyTags,
	codePoint,
	lastPage,
	lenientJson,
	parseCarJson,
	parseCarList,
	parseLength,
	parseSkins,
	parseTrackJson,
	parseTrackList,
	plainText,
	safeDecodeURIComponent
} from './content-parse.ts';
import { MAX_LIST_PAGE } from './limits.ts';

const carList = `
<a href="/cars?page=0">1</a><a href="/cars?page=13">14</a>
<div class="car-wrapper"> <div class="card"><img class="img img-fluid car-image" src="/content/cars/3dgas_ferrari360gt/skins/00_rosso_corsa/preview.jpg" alt="x">
<h3 class="mb-0">Ferrari 360 GT</h3> <span class="badge bg-mod">Mod</span>
<a class="download-car" target="_blank" href="https://www.overtake.gg/downloads/ferrari-360-gt.72293/"><i></i></a>
<span class="badge"><a class="text-black-50" href="/cars?q=%2Btags:%22race%22" >race</a></span>
<span class="badge"><a class="text-black-50" href="/cars?q=%2Btags:%22%23GT&#43;Classic%22" >#GT Classic</a></span>
</div> <a href="/car/3dgas_ferrari360gt" class="car-link"> </a> </div>
<div class="car-wrapper"> <img class="img img-fluid car-image" src="/content/cars/abarth500/skins/0_white_scorpion/preview.jpg">
<h3 class="mb-0">Abarth 500 EsseEsse</h3> <span class="badge bg-default-content">Default</span>
<a href="/car/abarth500" class="car-link"> </a> </div>`;

const trackList = `
<div class="track-wrapper"> <img class="img track-image" src="content/tracks/angleseynew/ui/angleseyclub/preview.png">
<h3 class="mb-0">Anglesey</h3> <span class="badge bg-mod">Mod</span>
<small>angleseyclub, angleseycoastal</small>
<a class="download-track" target="_blank" href="https://www.racedepartment.com/downloads/anglesey-circuit.9100/download"></a>
<a href="/track/angleseynew" class="track-link"> </a> </div>
<div class="track-wrapper"> <h3 class="mb-0">Nürburgring 2025</h3> <span class="badge bg-default-content">Default</span>
<small>&lt;default&gt;</small> <a href="/track/N%c3%bcrburgring%202025%201.0" class="track-link"></a> </div>`;

describe('list pages', () => {
	it('finds the last page', () => {
		expect(lastPage(carList)).toBe(13);
		expect(lastPage('<div></div>')).toBe(0);
	});

	it('parses cars', () => {
		const cars = parseCarList(carList);
		expect(cars).toHaveLength(2);
		expect(cars[0]).toEqual({
			model: '3dgas_ferrari360gt',
			name: 'Ferrari 360 GT',
			isMod: true,
			downloadUrl: 'https://www.overtake.gg/downloads/ferrari-360-gt.72293/',
			previewPath: '/content/cars/3dgas_ferrari360gt/skins/00_rosso_corsa/preview.jpg',
			tags: ['race', '#GT Classic']
		});
		expect(cars[1]).toMatchObject({ model: 'abarth500', isMod: false, downloadUrl: null });
	});

	it('parses tracks, including the default layout and encoded folder names', () => {
		const tracks = parseTrackList(trackList);
		expect(tracks[0]).toMatchObject({
			track: 'angleseynew',
			title: 'Anglesey',
			isMod: true,
			layouts: ['angleseyclub', 'angleseycoastal']
		});
		expect(tracks[1]).toMatchObject({
			track: 'Nürburgring 2025 1.0',
			isMod: false,
			downloadUrl: null,
			layouts: ['']
		});
	});

	it('lists skins once each', () => {
		const html = `<img src="/content/cars/abarth500/skins/pearl/preview.jpg"><img src="/content/cars/abarth500/skins/black_red/preview.jpg"><img src="/content/cars/abarth500/skins/pearl/preview.jpg">`;
		expect(parseSkins(html, 'abarth500')).toEqual(['pearl', 'black_red']);
	});
});

describe('lenientJson', () => {
	it('repairs common hand-written mistakes', () => {
		expect(lenientJson('\uFEFF{"name": "A",}')).toEqual({ name: 'A' });
		expect(lenientJson('{"description": "line one\nline two", "tags": ["a", "b",]}')).toEqual({
			description: 'line one line two',
			tags: ['a', 'b']
		});
		expect(lenientJson('null')).toBeNull();
		expect(lenientJson('{ broken')).toBeNull();
	});
});

describe('parseLength', () => {
	it.each([
		['4529 m', 4529],
		['4.182m', 4182],
		['3.809 m', 3809],
		['4.574km', 4574],
		['3,6km', 3600],
		['6.299 Km', 6299],
		['2.176 miles', 3502],
		['25809', 25809],
		[1287, 1287],
		['', null],
		['n/a', null]
	])('%s -> %s', (input, metres) => {
		expect(parseLength(input)).toBe(metres);
	});
});

describe('ui json', () => {
	it('reads car specs from strings', () => {
		const car = parseCarJson({
			brand: 'Abarth',
			class: 'Street',
			year: '2010',
			description: 'Fast.<br/><br/>Very &amp; agile.',
			tags: ['fwd', 'manual', '#small sports', 'fwd'],
			specs: {
				bhp: '160bhp',
				torque: '230Nm',
				weight: '1025kg',
				topspeed: '211km/h',
				acceleration: '7.4s 0-100',
				pwratio: '6.40kg/hp'
			}
		});
		expect(car).toMatchObject({
			brand: 'Abarth',
			class: 'street',
			year: 2010,
			description: 'Fast.\n\nVery & agile.',
			tags: ['fwd', 'manual', '#small sports'],
			bhp: 160,
			torqueNm: 230,
			weightKg: 1025,
			topSpeedKmh: 211,
			accelerationS: 7.4,
			pwRatio: 6.4
		});
		expect(parseCarJson(null).bhp).toBeNull();
		expect(parseCarJson({ class: 'Racing' }).class).toBe('race');
		expect(parseCarJson({ specs: { bhp: '--', acceleration: '--s 0-100' } })).toMatchObject({
			bhp: null,
			accelerationS: null
		});
	});

	it('reads track info', () => {
		expect(
			parseTrackJson({
				name: 'Anglesey Club',
				country: 'Great Britain',
				length: '1287',
				width: '12m',
				pitboxes: '18',
				run: 'Clockwise',
				year: '1995'
			})
		).toMatchObject({ lengthM: 1287, width: '12m', pitboxes: 18, run: 'clockwise', year: 1995 });
		expect(parseTrackJson({ run: 'Anti-Clockwise', width: 'm' })).toMatchObject({
			run: 'anticlockwise',
			width: null
		});
	});

	it('strips html from descriptions', () => {
		expect(plainText('<p>A</p><p>B<br>C</p>')).toBe('A\n\nB\nC');
	});

	it('classifies tags', () => {
		expect(classifyTags(['race', 'RWD', 'semiautomatic', '#GTC60', '#'])).toEqual({
			drivetrain: 'RWD',
			transmission: 'semiautomatic',
			series: ['#GTC60']
		});
	});
});

describe('download links', () => {
	const carWith = (href: string) =>
		`<div class="car-wrapper"><h3>Car</h3><a class="download-car" href="${href}"></a><a href="/car/x"></a></div>`;
	const trackWith = (href: string) =>
		`<div class="track-wrapper"><h3>Track</h3><a class="download-track" target="_blank" href="${href}"></a><a href="/track/x"></a></div>`;
	const car = (href: string) => parseCarList(carWith(href))[0]!.downloadUrl;
	const track = (href: string) => parseTrackList(trackWith(href))[0]!.downloadUrl;

	it('keeps http(s) links, with entities decoded', () => {
		for (const get of [car, track]) {
			expect(get('https://example.test/dl?a=1&amp;b=2')).toBe('https://example.test/dl?a=1&b=2');
			expect(get('http://example.test/x')).toBe('http://example.test/x');
			expect(get(' https://example.test/x ')).toBe('https://example.test/x');
		}
	});

	it.each([
		'javascript:alert(1)',
		'JAVASCRIPT:alert(1)',
		'&#106;avascript:alert(1)',
		'&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)',
		'java&#9;script:alert(1)',
		'java&#10;script:alert(1)',
		'java&#13;script:alert(1)',
		'&#0;javascript:alert(1)',
		'&#x6a;avascript:alert(1)',
		'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
		'&#100;ata:text/html,x',
		'vbscript:msgbox(1)',
		'file:///etc/passwd',
		'/downloads/relative',
		'//example.test/protocol-relative',
		'ftp://example.test/x',
		'https://',
		'&#99999999;',
		'   '
	])('drops %j', (href) => {
		expect(car(href)).toBeNull();
		expect(track(href)).toBeNull();
	});

	it('is null when there is no download link', () => {
		expect(
			parseCarList('<div class="car-wrapper"><h3>C</h3><a href="/car/x"></a></div>')[0]!.downloadUrl
		).toBeNull();
		expect(
			parseTrackList('<div class="track-wrapper"><h3>T</h3><a href="/track/x"></a></div>')[0]!
				.downloadUrl
		).toBeNull();
	});
});

describe('entities', () => {
	it('codePoint is null outside the Unicode range', () => {
		expect(codePoint(65)).toBe('A');
		expect(codePoint(0x10ffff)).toBe(String.fromCodePoint(0x10ffff));
		expect(codePoint(0x110000)).toBeNull();
		expect(codePoint(-1)).toBeNull();
		expect(codePoint(1.5)).toBeNull();
		expect(codePoint(Number.NaN)).toBeNull();
		expect(codePoint(Number('9'.repeat(400)))).toBeNull();
	});

	it('a car name with an out-of-range entity does not break the whole page', () => {
		const html =
			'<div class="car-wrapper"><h3>Bad &#99999999; car</h3><a href="/car/bad"></a></div>' +
			'<div class="car-wrapper"><h3>Good</h3><a href="/car/good"></a></div>';
		expect(parseCarList(html).map((c) => c.name)).toEqual(['Bad &#99999999; car', 'Good']);
		expect(plainText('x &#1114112; y')).toBe('x &#1114112; y');
	});

	it('safeDecodeURIComponent returns malformed input as it is', () => {
		expect(safeDecodeURIComponent('a%20b')).toBe('a b');
		expect(safeDecodeURIComponent('%E0%A4%A')).toBe('%E0%A4%A');
		expect(safeDecodeURIComponent('100%')).toBe('100%');
	});
});

describe('lastPage limits', () => {
	it('clamps a huge page number', () => {
		expect(MAX_LIST_PAGE).toBe(500);
		expect(lastPage('<a href="/cars?page=99999999999">x</a>')).toBe(MAX_LIST_PAGE);
		expect(lastPage('<a href="/cars?page=1e9">x</a>')).toBe(1);
		expect(lastPage(`<a href="?page=${'9'.repeat(400)}">x</a>`)).toBe(MAX_LIST_PAGE);
	});

	it('keeps page numbers at and below the limit', () => {
		expect(lastPage('?page=500')).toBe(500);
		expect(lastPage('?page=499 ?page=3')).toBe(499);
		expect(lastPage('?page=501')).toBe(500);
	});

	it('copes with very many page links', () => {
		const html = Array.from({ length: 200_000 }, (_, i) => `?page=${i % 400}`).join(' ');
		expect(lastPage(html)).toBe(399);
	});
});

describe('classifyTags with mod-author tags', () => {
	it.each([
		'constructor',
		'toString',
		'__proto__',
		'hasOwnProperty',
		'valueOf',
		'isPrototypeOf',
		'__defineGetter__',
		'toLocaleString',
		'CONSTRUCTOR',
		'__PROTO__'
	])('ignores the tag %j', (tag) => {
		expect(classifyTags([tag])).toEqual({ drivetrain: null, transmission: null, series: [] });
		expect(classifyTags([tag, 'AWD']).drivetrain).toBe('AWD');
		expect(classifyTags([tag, '4wd']).drivetrain).toBe('AWD');
	});

	it('classifies every known drivetrain', () => {
		expect(classifyTags(['rwd']).drivetrain).toBe('RWD');
		expect(classifyTags(['FWD']).drivetrain).toBe('FWD');
		expect(classifyTags(['awd']).drivetrain).toBe('AWD');
		expect(classifyTags(['4WD']).drivetrain).toBe('AWD');
		expect(classifyTags([]).drivetrain).toBeNull();
	});
});
