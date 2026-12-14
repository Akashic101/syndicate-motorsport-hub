/**
 * Round-trips the Discord match list through an Excel file whose ID columns are text,
 * so Excel cannot turn 123456789012345678 into 1.23457E+17.
 *
 *   bun run wrapped:links export    .tsv → .xlsx (to edit)
 *   bun run wrapped:links import    .xlsx → .tsv (what the generator reads); keeps a backup
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { configFor } from './config.ts';
import { isDiscordId, isSteamId } from './links.ts';

const TSV = '.cache/wrapped/discord-matches.tsv';
const XLSX = '.cache/wrapped/discord-matches.xlsx';
const COLUMNS = [
	'confidence',
	'driver_guid',
	'driver_names',
	'sessions_2026',
	'discord_id',
	'discord_names',
	'messages_2026',
	'score',
	'runner_up_score'
] as const;
// Kept as text so Excel can't reformat them (long IDs lose digits; 1.00 can become a date).
const TEXT_COLUMNS = new Set(['driver_guid', 'discord_id', 'score', 'runner_up_score']);
const ORDER: Record<string, number> = { review: 0, none: 1, confirmed: 2, high: 3, registered: 4 };
const FILL: Record<string, string> = {
	review: 'FFFFF2CC',
	none: 'FFF4CCCC',
	confirmed: 'FFD9EAD3',
	high: 'FFE8F0FE',
	registered: 'FFD0E0E3'
};

type Row = Record<(typeof COLUMNS)[number], string>;

function readTsv(): Row[] {
	// Tolerates a file that Excel has saved: CRLF line endings and quoted fields.
	const unquote = (v: string) => v.trim().replace(/^"(.*)"$/, '$1');
	const [header, ...lines] = readFileSync(TSV, 'utf8').replace(/\r/g, '').trim().split('\n');
	const cols = header!.split('\t').map(unquote);
	return lines.map((line) => {
		const f = line.split('\t');
		// Excel quotes the ";"-joined team IDs; names may legitimately contain quotes.
		return Object.fromEntries(
			COLUMNS.map((c) => {
				const v = f[cols.indexOf(c)] ?? '';
				return [c, c === 'driver_guid' || c === 'discord_id' ? unquote(v) : v];
			})
		) as Row;
	});
}

async function exportSheet() {
	const ignored = configFor(2026).ignoredNames;
	const rows = readTsv()
		// Only real drivers: one Steam ID, not a placeholder name.
		.filter(
			(r) =>
				isSteamId(r.driver_guid) &&
				!r.driver_names.split(' / ').every((n) => ignored.test(n.trim()))
		)
		.sort(
			(a, b) =>
				(ORDER[a.confidence] ?? 9) - (ORDER[b.confidence] ?? 9) ||
				Number(b.sessions_2026) - Number(a.sessions_2026)
		);

	const wb = new ExcelJS.Workbook();
	const help = wb.addWorksheet('How to');
	[
		'Discord links for Syndicate Wrapped',
		'',
		'1. Work through the yellow "review" rows first, then the red "none" rows (sorted by sessions driven).',
		'2. Correct match: set confidence to "confirmed". Wrong match: paste the right Discord ID and set "confirmed".',
		'3. Discord ID: Discord settings > Advanced > Developer Mode on, then right-click the user > Copy User ID.',
		'4. The ID columns are formatted as text. Paste with Paste Special > Values (Cmd+Shift+V) so they stay text.',
		'5. Only "registered", "high" and "confirmed" rows are used. Leave a row alone to skip it.',
		'   "registered" = the member linked their Steam ID themselves (steam_discord_id_map); those always win.',
		'6. Save this file (keep .xlsx) and tell Claude, or run: bun run wrapped:links import'
	].forEach((t, i) => {
		help.getCell(`A${i + 1}`).value = t;
		if (i === 0) help.getCell(`A${i + 1}`).font = { bold: true, size: 14 };
	});
	help.getColumn(1).width = 120;

	const ws = wb.addWorksheet('Links', { views: [{ state: 'frozen', ySplit: 1 }] });
	ws.columns = COLUMNS.map((key) => ({
		header: key,
		key,
		width:
			{ driver_names: 34, discord_names: 40, driver_guid: 22, discord_id: 24 }[key as string] ?? 14,
		style: TEXT_COLUMNS.has(key) ? { numFmt: '@' } : {}
	}));
	ws.getRow(1).font = { bold: true };
	ws.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + COLUMNS.length)}1` };
	for (const r of rows) {
		const row = ws.addRow({
			...r,
			sessions_2026: Number(r.sessions_2026) || 0,
			messages_2026: r.messages_2026 === '' ? '' : Number(r.messages_2026)
		});
		// Text cells stay text even when Excel re-saves them.
		for (const c of TEXT_COLUMNS) {
			const cell = row.getCell(c);
			cell.numFmt = '@';
			cell.value = String(r[c as keyof Row] ?? '');
		}
		const fill = FILL[r.confidence];
		if (fill)
			row.getCell('confidence').fill = {
				type: 'pattern',
				pattern: 'solid',
				fgColor: { argb: fill }
			};
		row.getCell('confidence').dataValidation = {
			type: 'list',
			allowBlank: false,
			formulae: ['"registered,high,confirmed,review,none"']
		};
	}
	// Pre-format empty rows below too, in case links are added at the bottom.
	for (let i = rows.length + 2; i <= rows.length + 50; i++) {
		for (const c of TEXT_COLUMNS) ws.getRow(i).getCell(c).numFmt = '@';
	}
	await wb.xlsx.writeFile(XLSX);
	console.log(
		`Wrote ${XLSX}: ${rows.length} drivers (${rows.filter((r) => r.confidence === 'review').length} review, ${rows.filter((r) => r.confidence === 'none').length} none)`
	);
}

function cellText(v: ExcelJS.CellValue): { text: string; mangled: boolean } {
	if (v === null || v === undefined) return { text: '', mangled: false };
	// A number here means Excel converted the ID and lost its last digits.
	if (typeof v === 'number') return { text: String(v), mangled: true };
	if (typeof v === 'object' && 'richText' in v)
		return {
			text: v.richText
				.map((t) => t.text)
				.join('')
				.trim(),
			mangled: false
		};
	if (typeof v === 'object' && 'result' in v) {
		const r = v.result;
		return {
			text: typeof r === 'string' || typeof r === 'number' ? String(r).trim() : '',
			mangled: typeof r === 'number'
		};
	}
	if (typeof v === 'object' && 'text' in v) return { text: String(v.text).trim(), mangled: false };
	if (typeof v === 'string' || typeof v === 'boolean')
		return { text: String(v).trim(), mangled: false };
	return { text: '', mangled: false };
}

async function importSheet() {
	if (!existsSync(XLSX))
		throw new Error(`${XLSX} not found: run "bun run wrapped:links export" first`);
	const wb = new ExcelJS.Workbook();
	await wb.xlsx.readFile(XLSX);
	const ws = wb.getWorksheet('Links');
	if (!ws) throw new Error('Sheet "Links" is missing');
	const header = (ws.getRow(1).values as ExcelJS.CellValue[]).map((v) => cellText(v).text);
	const col = (name: string) => header.indexOf(name);

	const edited = new Map<string, Row>();
	const problems: string[] = [];
	ws.eachRow((row, n) => {
		if (n === 1) return;
		const get = (name: string) => cellText(row.getCell(col(name)).value);
		const guid = get('driver_guid');
		if (!guid.text) return;
		const discord = get('discord_id');
		const confidence = get('confidence').text.toLowerCase();
		if (!isSteamId(guid.text) || guid.mangled)
			problems.push(`row ${n}: Steam ID "${guid.text}" was changed by Excel`);
		if (discord.text && (discord.mangled || !isDiscordId(discord.text)))
			problems.push(
				`row ${n} (${get('driver_names').text}): Discord ID "${discord.text}" is not a valid ID; paste it again as text`
			);
		edited.set(guid.text, {
			...(Object.fromEntries(COLUMNS.map((c) => [c, get(c).text])) as Row),
			confidence,
			discord_id: discord.mangled ? '' : discord.text
		});
	});

	// Merge into the full TSV (which also holds team entries the sheet leaves out).
	const all = readTsv().map((r) => edited.get(r.driver_guid) ?? r);
	const known = new Set(all.map((r) => r.driver_guid));
	for (const [guid, r] of edited) if (!known.has(guid)) all.push(r);
	const backup = `${TSV}.${new Date().toISOString().replace(/[:.]/g, '-')}.bak`;
	copyFileSync(TSV, backup);
	writeFileSync(
		TSV,
		[COLUMNS.join('\t'), ...all.map((r) => COLUMNS.map((c) => r[c]).join('\t'))].join('\n') + '\n'
	);

	const count = (c: string) =>
		all.filter((r) => r.confidence === c && isSteamId(r.driver_guid)).length;
	console.log(`Updated ${TSV} (backup: ${backup})`);
	console.log(
		`high ${count('high')} · confirmed ${count('confirmed')} · review ${count('review')} · none ${count('none')}`
	);
	if (problems.length) {
		console.warn(`\n${problems.length} problem(s), those IDs were NOT used:`);
		for (const p of problems) console.warn(`  ${p}`);
		process.exitCode = 1;
	}
}

const command = process.argv[2];
if (command === 'export') await exportSheet();
else if (command === 'import') await importSheet();
else {
	console.error('Usage: bun run wrapped:links export|import');
	process.exitCode = 1;
}
