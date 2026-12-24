/**
 * Discord scheduled events (created by sesh) → calendar_events rows. Pure functions, tested.
 * https://discord.com/developers/docs/resources/guild-scheduled-event
 */

import { own } from './own.ts';

export interface DiscordScheduledEvent {
	id: string;
	guild_id: string;
	channel_id: string | null;
	name: string;
	description?: string | null;
	scheduled_start_time: string;
	scheduled_end_time: string | null;
	/** 1 scheduled, 2 active, 3 completed, 4 canceled */
	status: number;
	/** 1 stage, 2 voice, 3 external */
	entity_type: number;
	entity_metadata: { location?: string } | null;
	image?: string | null;
	user_count?: number;
	[key: string]: unknown;
}

export interface Series {
	id: number;
	name: string;
	aliases: string[];
}

export type CalendarStatus = 'scheduled' | 'active' | 'completed' | 'canceled' | 'removed';

const STATUS: Record<number, CalendarStatus> = {
	1: 'scheduled',
	2: 'active',
	3: 'completed',
	4: 'canceled'
};

// "AC - …", "AC: …", "LMU - …": the sim the event runs in.
const GAME_PREFIX = /^(?:AC|ACC|LMU|AMS2?|RF2|iRacing|PC2)\s*[-:–]\s*/i;

const fold = (s: string) =>
	s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Splits a sesh title into its series and the event's own title, e.g.
 * "AC - Vintage Wednesday - TCL60s at Lydden Hill" → Vintage Wednesday, "TCL60s at Lydden Hill"
 * "AC: Syndicate Friday League | Round 8 | Knockhill" → Syndicate Friday League, "Round 8 · Knockhill".
 * Only known series are split off; anything else keeps its whole title (without the game).
 */
export function parseEventName(
	name: string,
	series: Series[]
): { seriesId: number | null; title: string } {
	const rest = name.trim().replace(GAME_PREFIX, '').trim();
	const parts = rest.includes('|')
		? rest.split('|').map((p) => p.trim())
		: rest.split(/\s+[-–]\s+/).map((p) => p.trim());
	const [head, ...tail] = parts.filter(Boolean);
	const joiner = rest.includes('|') ? ' · ' : ' - ';

	if (head && tail.length) {
		const h = fold(head);
		const match = series.find((s) => [s.name, ...s.aliases].some((n) => fold(n) === h));
		if (match) return { seriesId: match.id, title: tail.join(joiner) };
	}
	return { seriesId: null, title: rest.replace(/\s*\|\s*/g, ' · ') || name.trim() };
}

/** A place to show; sesh puts a link to its announcement here, which is not one. */
export function placeName(location: string | null | undefined): string | null {
	const l = location?.trim();
	return l && !/^https?:\/\//i.test(l) ? l : null;
}

export function coverUrl(e: DiscordScheduledEvent): string | null {
	return e.image
		? `https://cdn.discordapp.com/guild-events/${e.id}/${e.image}.png?size=1024`
		: null;
}

/** The row for calendar_events. Fields set by hand (championship, track, cars) are left out. */
export function toCalendarRow(e: DiscordScheduledEvent, series: Series[]) {
	const { seriesId, title } = parseEventName(e.name, series);
	// The creator is a Discord user: not needed, so not stored.
	const raw: Record<string, unknown> = { ...e };
	delete raw.creator;
	delete raw.creator_id;
	return {
		source: 'discord' as const,
		source_id: e.id,
		name: e.name.trim(),
		series_id: seriesId,
		title,
		description: e.description?.trim() || null,
		starts_at: e.scheduled_start_time,
		ends_at:
			e.scheduled_end_time && e.scheduled_end_time >= e.scheduled_start_time
				? e.scheduled_end_time
				: null,
		location: placeName(e.entity_metadata?.location),
		url: `https://discord.com/events/${e.guild_id}/${e.id}`,
		image_url: coverUrl(e),
		status: own(STATUS, e.status) ?? 'scheduled',
		interested_count: typeof e.user_count === 'number' ? e.user_count : null,
		raw
	};
}

/**
 * Discord lists only events that haven't finished. An event we have that Discord no longer
 * lists has ended if it already started, otherwise it was deleted or cancelled.
 */
export function goneStatus(startsAt: Date, now = new Date()): CalendarStatus {
	return startsAt <= now ? 'completed' : 'removed';
}
