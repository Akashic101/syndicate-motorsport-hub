import { describe, expect, it } from 'vitest';
import {
	goneStatus,
	parseEventName,
	placeName,
	toCalendarRow,
	type DiscordScheduledEvent,
	type Series
} from './discord-events.ts';

const series: Series[] = [
	{ id: 1, name: 'Vintage Wednesday', aliases: [] },
	{ id: 2, name: 'Tuesday Shenanigans', aliases: ['Tuesday Shenanigans Night'] },
	{ id: 3, name: 'Syndicate Friday League', aliases: [] }
];

describe('parseEventName', () => {
	it('splits known series off sesh titles', () => {
		expect(parseEventName('AC - Vintage Wednesday - TCL60s at Lydden Hill', series)).toEqual({
			seriesId: 1,
			title: 'TCL60s at Lydden Hill'
		});
		expect(parseEventName('AC - tuesday shenanigans - TCR At Vila Real', series)).toEqual({
			seriesId: 2,
			title: 'TCR At Vila Real'
		});
	});

	it('keeps dashes inside the event title', () => {
		expect(parseEventName('AC - Vintage Wednesday - Group C - Sandown Raceway', series)).toEqual({
			seriesId: 1,
			title: 'Group C - Sandown Raceway'
		});
	});

	it('reads the league format', () => {
		expect(
			parseEventName('AC: Syndicate Friday League | Round 8 | Knockhill Reverse', series)
		).toEqual({ seriesId: 3, title: 'Round 8 · Knockhill Reverse' });
	});

	it('matches aliases', () => {
		expect(parseEventName('AC - Tuesday Shenanigans Night - Spa', series).seriesId).toBe(2);
	});

	it('keeps the whole title when the series is unknown', () => {
		expect(parseEventName('AC - Saturday - Spa 24h', series)).toEqual({
			seriesId: null,
			title: 'Saturday - Spa 24h'
		});
		expect(parseEventName('LMU - Sunday Fun Race - Le Mans', series)).toEqual({
			seriesId: null,
			title: 'Sunday Fun Race - Le Mans'
		});
		expect(parseEventName('Sugo 400', series)).toEqual({ seriesId: null, title: 'Sugo 400' });
		expect(parseEventName('AC -  Vintage Holiday break Time Attack', series)).toEqual({
			seriesId: null,
			title: 'Vintage Holiday break Time Attack'
		});
	});

	it('does not take a series name alone as a title', () => {
		expect(parseEventName('AC - Vintage Wednesday', series)).toEqual({
			seriesId: null,
			title: 'Vintage Wednesday'
		});
	});
});

describe('toCalendarRow', () => {
	const event: DiscordScheduledEvent = {
		id: '1580351468215734473',
		guild_id: '766219928109580318',
		channel_id: null,
		name: 'AC - Vintage Wednesday - PCS Sportscars Valentino Park ',
		description: '  Bring your best lap  ',
		scheduled_start_time: '2026-12-16T20:00:00+00:00',
		scheduled_end_time: '2026-12-16T22:00:00+00:00',
		status: 1,
		entity_type: 3,
		entity_metadata: { location: 'Syndicate Motorsports #1' },
		image: 'abc123',
		user_count: 7,
		creator_id: '42',
		creator: { id: '42', username: 'someone' }
	};

	it.each([
		[1, 'scheduled'],
		[2, 'active'],
		[3, 'completed'],
		[4, 'canceled'],
		[99, 'scheduled'],
		['constructor', 'scheduled'],
		['toString', 'scheduled'],
		['__proto__', 'scheduled']
	])('maps status %j to %j', (status, expected) => {
		expect(toCalendarRow({ ...event, status: status as number }, series).status).toBe(expected);
	});

	it('maps a Discord event', () => {
		const row = toCalendarRow(event, series);
		expect(row).toMatchObject({
			source: 'discord',
			source_id: '1580351468215734473',
			name: 'AC - Vintage Wednesday - PCS Sportscars Valentino Park',
			series_id: 1,
			title: 'PCS Sportscars Valentino Park',
			description: 'Bring your best lap',
			starts_at: '2026-12-16T20:00:00+00:00',
			ends_at: '2026-12-16T22:00:00+00:00',
			location: 'Syndicate Motorsports #1',
			url: 'https://discord.com/events/766219928109580318/1580351468215734473',
			image_url: 'https://cdn.discordapp.com/guild-events/1580351468215734473/abc123.png?size=1024',
			status: 'scheduled',
			interested_count: 7
		});
	});

	it('does not keep who created the event', () => {
		const row = toCalendarRow(event, series);
		expect(row.raw).not.toHaveProperty('creator');
		expect(row.raw).not.toHaveProperty('creator_id');
		expect(row.raw).toHaveProperty('entity_type', 3);
	});

	it('handles missing optional fields and odd end times', () => {
		const row = toCalendarRow(
			{
				...event,
				description: null,
				image: null,
				user_count: undefined,
				entity_metadata: null,
				status: 2,
				scheduled_end_time: '2026-12-16T19:00:00+00:00'
			},
			series
		);
		expect(row).toMatchObject({
			description: null,
			image_url: null,
			interested_count: null,
			location: null,
			status: 'active',
			ends_at: null
		});
	});
});

describe('placeName', () => {
	it('keeps text and drops links', () => {
		expect(placeName(' Syndicate Motorsports #1 ')).toBe('Syndicate Motorsports #1');
		expect(placeName('https://discord.com/channels/1/2/3')).toBeNull();
		expect(placeName(null)).toBeNull();
	});
});

describe('goneStatus', () => {
	const now = new Date('2026-12-10T20:00:00Z');
	it('treats started events as completed and future ones as removed', () => {
		expect(goneStatus(new Date('2026-12-09T20:00:00Z'), now)).toBe('completed');
		expect(goneStatus(new Date('2026-12-16T20:00:00Z'), now)).toBe('removed');
	});
});
