import type { Sql } from 'postgres';
import { SINGLE_DRIVER, type WrappedConfig } from './config.ts';

export interface TrackRef {
	name: string;
	year: number | null;
	layout: string | null;
}

export interface RacingStats {
	guid: string;
	name: string;
	nation: string | null;
	sessions: number;
	races: number;
	qualifying: number;
	practice: number;
	daysOnTrack: number;
	wins: number;
	podiums: number;
	poles: number;
	bestFinish: number | null;
	avgFinish: number | null;
	fastestRaceLaps: number;
	laps: number;
	cleanLaps: number;
	msOnTrack: number;
	/** Distance of all recorded laps, from the track lengths in the car/track catalogue. */
	km: number;
	/** Share of laps (0–1) on tracks whose length is known; the rest are not in km. */
	kmCoverage: number;
	kmRank: number;
	tracks: number;
	cars: number;
	topTrack: (TrackRef & { laps: number }) | null;
	topCar: { name: string; laps: number } | null;
	topServer: { name: string; sessions: number } | null;
	/** Sessions per month, January first. */
	months: number[];
	busiestMonth: number | null;
	favouriteWeekday: number | null;
	/** Latest local start time of a session, e.g. "23:41". */
	latestStart: string | null;
	comeback: { gain: number; grid: number; position: number; track: TrackRef; date: string } | null;
	improved: {
		track: TrackRef;
		car: string;
		firstMs: number;
		bestMs: number;
		sessions: number;
	} | null;
	rival: { guid: string; name: string; adjacent: number; together: number; ahead: number } | null;
	carContacts: number;
	envContacts: number;
	contactMagnet: { name: string; count: number } | null;
	hardestHit: number | null;
	teams: string[];
	lapsRank: number;
	racesRank: number;
	drivers: number;
}

export async function racingStats(
	sql: Sql,
	cfg: WrappedConfig,
	guid: string,
	carName: (id: string) => string
): Promise<RacingStats | null> {
	const tz = cfg.timeZone;
	const from = sql`(${cfg.from}::date::timestamp at time zone ${tz})`;
	const until = sql`(${cfg.until}::date::timestamp at time zone ${tz})`;
	const s = sql`select id, type, date, track_name, track_config, server_id from sessions where duplicate_of is null and date >= ${from} and date < ${until}`;
	const track = (name: string, config: string | null) =>
		sql`(select json_build_object('name', coalesce(t.name, ${name}), 'year', t.year, 'layout', t.layout) from track_info t where t.track_name = ${name} and t.track_config is not distinct from ${config})`;

	const [driver] = await sql<
		{ guid: string; name: string; nation: string | null }[]
	>`select guid, name, nation from drivers where guid = ${guid}`;
	if (!driver) return null;

	const [totals] = await sql<
		{
			sessions: number;
			races: number;
			qualifying: number;
			practice: number;
			days: number;
			wins: number;
			podiums: number;
			poles: number;
			best_finish: number | null;
			avg_finish: number | null;
			tracks: number;
			cars: number;
		}[]
	>`
		with s as (${s}), r as (select r.*, s.type, s.date, s.track_name, s.track_config from results r join s on s.id = r.session_id where r.driver_guid = ${guid})
		select count(distinct session_id)::int sessions,
			count(distinct session_id) filter (where type = 'RACE')::int races,
			count(distinct session_id) filter (where type = 'QUALIFY')::int qualifying,
			count(distinct session_id) filter (where type = 'PRACTICE')::int practice,
			count(distinct (date at time zone ${tz})::date)::int days,
			count(*) filter (where type = 'RACE' and position = 1 and num_laps > 0 and not disqualified)::int wins,
			count(*) filter (where type = 'RACE' and position <= 3 and num_laps > 0 and not disqualified)::int podiums,
			count(*) filter (where type = 'QUALIFY' and position = 1 and best_lap_ms is not null)::int poles,
			min(position) filter (where type = 'RACE' and num_laps > 0 and not disqualified)::int best_finish,
			round(avg(position) filter (where type = 'RACE' and num_laps > 0 and not disqualified), 1)::float avg_finish,
			count(distinct (track_name, track_config))::int tracks,
			count(distinct car_model)::int cars
		from r`;
	if (!totals || totals.sessions === 0) return null;

	const [laps] = await sql<{ laps: number; clean: number; ms: number }[]>`
		with s as (${s}) select count(*)::int laps, count(*) filter (where cuts = 0)::int clean, coalesce(sum(lap_time_ms), 0)::float ms
		from laps l join s on s.id = l.session_id where l.driver_guid = ${guid}`;

	// Laps × layout length (only lengths that match the lap times, see public.track_lengths).
	// Out- and in-laps aren't recorded, so this is a lower bound.
	const [dist] = await sql<{ m: number; known: number; total: number }[]>`
		with s as (${s})
		select coalesce(sum(ct.length_m), 0)::float m, count(ct.length_m)::int known, count(*)::int total
		from laps l join s on s.id = l.session_id
		left join track_lengths ct on ct.track_name = s.track_name and ct.track_config = coalesce(s.track_config, '') and ct.plausible
		where l.driver_guid = ${guid}`;
	const [distRank] = await sql<{ rank: number }[]>`
		with s as (${s}),
		d as (select l.driver_guid g, sum(ct.length_m) m from laps l join s on s.id = l.session_id
			join track_lengths ct on ct.track_name = s.track_name and ct.track_config = coalesce(s.track_config, '') and ct.plausible
			where l.driver_guid ~ ${SINGLE_DRIVER} group by 1)
		select (select count(*) from d where m > ${dist?.m ?? 0})::int + 1 rank`;

	const [purple] = await sql<{ n: number }[]>`
		with s as (${s}), best as (
			select session_id, min(best_lap_ms) m from results
			where session_id in (select id from s where type = 'RACE') and best_lap_ms is not null group by 1)
		select count(*)::int n from results r join best b using (session_id) where r.driver_guid = ${guid} and r.best_lap_ms = b.m`;

	const [topTrack] = await sql<{ track_name: string; track_config: string | null; laps: number }[]>`
		with s as (${s}) select s.track_name, s.track_config, count(*)::int laps from laps l join s on s.id = l.session_id
		where l.driver_guid = ${guid} group by 1, 2 order by 3 desc limit 1`;
	const [topCar] = await sql<{ car_model: string; laps: number }[]>`
		with s as (${s}) select l.car_model, count(*)::int laps from laps l join s on s.id = l.session_id
		where l.driver_guid = ${guid} and l.car_model is not null group by 1 order by 2 desc limit 1`;
	const [topServer] = await sql<{ name: string; sessions: number }[]>`
		with s as (${s}) select v.name, count(distinct r.session_id)::int sessions from results r join s on s.id = r.session_id
		join servers v on v.id = s.server_id where r.driver_guid = ${guid} group by 1 order by 2 desc limit 1`;

	const monthRows = await sql<{ m: number; n: number }[]>`
		with s as (${s}) select extract(month from s.date at time zone ${tz})::int m, count(distinct s.id)::int n
		from results r join s on s.id = r.session_id where r.driver_guid = ${guid} group by 1`;
	const months = Array.from({ length: 12 }, (_, i) => monthRows.find((r) => r.m === i + 1)?.n ?? 0);
	const busiest = months.indexOf(Math.max(...months));

	const [weekday] = await sql<{ d: number; n: number }[]>`
		with s as (${s}) select extract(isodow from s.date at time zone ${tz})::int d, count(distinct s.id)::int n
		from results r join s on s.id = r.session_id where r.driver_guid = ${guid} group by 1 order by 2 desc limit 1`;
	// "Latest" start counts past midnight as later than the evening (until 06:00).
	const [late] = await sql<{ t: string }[]>`
		with s as (${s}) select to_char(s.date at time zone ${tz}, 'HH24:MI') t from results r join s on s.id = r.session_id
		where r.driver_guid = ${guid}
		order by (extract(hour from s.date at time zone ${tz})::int + 18) % 24 desc, extract(minute from s.date at time zone ${tz}) desc limit 1`;

	const [comeback] = await sql<
		{
			gain: number;
			grid: number;
			position: number;
			track_name: string;
			track_config: string | null;
			d: string;
		}[]
	>`
		with s as (${s}) select r.grid_position - r.position gain, r.grid_position grid, r.position, s.track_name, s.track_config,
			to_char(s.date at time zone ${tz}, 'DD Mon') d
		from results r join s on s.id = r.session_id
		where r.driver_guid = ${guid} and s.type = 'RACE' and r.num_laps > 0 and not r.disqualified and r.grid_position > 0
		order by 1 desc, s.date desc limit 1`;

	const [improved] = await sql<
		{
			track_name: string;
			track_config: string | null;
			car_model: string;
			first_ms: number;
			best_ms: number;
			n: number;
		}[]
	>`
		with s as (${s}),
		per as (
			select s.track_name, s.track_config, l.car_model, s.date, min(l.lap_time_ms) best
			from laps l join s on s.id = l.session_id
			where l.driver_guid = ${guid} and l.cuts = 0 and l.car_model is not null
			group by 1, 2, 3, s.id, s.date),
		agg as (select track_name, track_config, car_model, min(best) best from per group by 1, 2, 3),
		-- Sessions more than 10% off the year's best (wet, broken, cut short) are not a fair start point.
		valid as (select p.* from per p join agg a using (track_name, track_config, car_model) where p.best <= a.best * 1.1),
		first as (select distinct on (track_name, track_config, car_model) * from valid order by track_name, track_config, car_model, date),
		counts as (select track_name, track_config, car_model, count(*) n from valid group by 1, 2, 3)
		select f.track_name, f.track_config, f.car_model, f.best first_ms, a.best best_ms, c.n::int
		from first f join agg a using (track_name, track_config, car_model) join counts c using (track_name, track_config, car_model)
		where c.n >= 3 and f.best > a.best
		order by (f.best - a.best)::float / f.best desc limit 1`;

	const [rival] = await sql<
		{ driver_guid: string; name: string; adjacent: number; together: number; ahead: number }[]
	>`
		with s as (${s}),
		me as (select r.session_id, r.position from results r join s on s.id = r.session_id
			where r.driver_guid = ${guid} and s.type = 'RACE' and r.num_laps > 0 and not r.disqualified),
		opp as (select o.driver_guid, o.driver_name, o.position, me.position mine from me
			join results o on o.session_id = me.session_id and o.driver_guid <> ${guid} and o.driver_guid ~ ${SINGLE_DRIVER} and o.num_laps > 0 and not o.disqualified)
		select driver_guid, max(driver_name) name, count(*) filter (where abs(position - mine) = 1)::int adjacent,
			count(*)::int together, count(*) filter (where mine < position)::int ahead
		from opp where driver_guid is not null group by 1 order by 3 desc, 4 desc limit 1`;

	const [contacts] = await sql<{ car: number; env: number; hardest: number | null }[]>`
		with s as (${s}) select count(*) filter (where e.type = 'COLLISION_WITH_CAR')::int car,
			count(*) filter (where e.type <> 'COLLISION_WITH_CAR')::int env, max(e.impact_speed)::float hardest
		from events e join s on s.id = e.session_id where e.driver_guid = ${guid} and not coalesce(e.after_session_end, false)`;
	const [magnet] = await sql<{ name: string; n: number }[]>`
		with s as (${s}) select max(e.other_driver_name) name, count(*)::int n from events e join s on s.id = e.session_id
		where e.driver_guid = ${guid} and e.type = 'COLLISION_WITH_CAR' and not coalesce(e.after_session_end, false)
			and e.other_driver_guid ~ ${SINGLE_DRIVER}
		group by e.other_driver_guid order by 2 desc limit 1`;

	const teams = await sql<{ team: string; n: number }[]>`
		select team, count(*)::int n from team_entries
		where driver_guid = ${guid} and date >= ${from} and date < ${until} group by 1 order by 2 desc`;

	const [ranks] = await sql<{ laps_rank: number; races_rank: number; drivers: number }[]>`
		with s as (${s}),
		l as (select l.driver_guid g, count(*) n from laps l join s on s.id = l.session_id where l.driver_guid ~ ${SINGLE_DRIVER} group by 1),
		r as (select r.driver_guid g, count(distinct r.session_id) n from results r join s on s.id = r.session_id where s.type = 'RACE' and r.driver_guid ~ ${SINGLE_DRIVER} group by 1),
		d as (select distinct r.driver_guid g from results r join s on s.id = r.session_id where r.driver_guid ~ ${SINGLE_DRIVER})
		select (select count(*) from l where n > coalesce((select n from l where g = ${guid}), 0))::int + 1 laps_rank,
			(select count(*) from r where n > coalesce((select n from r where g = ${guid}), 0))::int + 1 races_rank,
			(select count(*) from d)::int drivers`;

	const trackRef = async (name: string, config: string | null): Promise<TrackRef> => {
		const [row] = await sql<{ t: TrackRef | null }[]>`select ${track(name, config)} t`;
		return row?.t ?? { name, year: null, layout: null };
	};

	return {
		guid,
		name: driver.name,
		nation: driver.nation,
		sessions: totals.sessions,
		races: totals.races,
		qualifying: totals.qualifying,
		practice: totals.practice,
		daysOnTrack: totals.days,
		wins: totals.wins,
		podiums: totals.podiums,
		poles: totals.poles,
		bestFinish: totals.best_finish,
		avgFinish: totals.avg_finish,
		fastestRaceLaps: purple?.n ?? 0,
		laps: laps?.laps ?? 0,
		cleanLaps: laps?.clean ?? 0,
		msOnTrack: laps?.ms ?? 0,
		km: Math.round((dist?.m ?? 0) / 1000),
		kmCoverage: dist && dist.total > 0 ? dist.known / dist.total : 0,
		kmRank: distRank?.rank ?? 0,
		tracks: totals.tracks,
		cars: totals.cars,
		topTrack: topTrack
			? { ...(await trackRef(topTrack.track_name, topTrack.track_config)), laps: topTrack.laps }
			: null,
		topCar: topCar ? { name: carName(topCar.car_model), laps: topCar.laps } : null,
		topServer: topServer ? { name: topServer.name, sessions: topServer.sessions } : null,
		months,
		busiestMonth: Math.max(...months) > 0 ? busiest + 1 : null,
		favouriteWeekday: weekday?.d ?? null,
		latestStart: late?.t ?? null,
		comeback:
			comeback && comeback.gain > 0
				? {
						gain: comeback.gain,
						grid: comeback.grid,
						position: comeback.position,
						track: await trackRef(comeback.track_name, comeback.track_config),
						date: comeback.d
					}
				: null,
		improved: improved
			? {
					track: await trackRef(improved.track_name, improved.track_config),
					car: carName(improved.car_model),
					firstMs: improved.first_ms,
					bestMs: improved.best_ms,
					sessions: improved.n
				}
			: null,
		rival:
			rival && rival.adjacent > 0
				? {
						guid: rival.driver_guid,
						name: rival.name,
						adjacent: rival.adjacent,
						together: rival.together,
						ahead: rival.ahead
					}
				: null,
		carContacts: contacts?.car ?? 0,
		envContacts: contacts?.env ?? 0,
		contactMagnet: magnet ? { name: magnet.name, count: magnet.n } : null,
		hardestHit: contacts?.hardest ?? null,
		teams: teams.map((t) => t.team),
		lapsRank: ranks!.laps_rank,
		racesRank: ranks!.races_rank,
		drivers: ranks!.drivers
	};
}

export interface RatingStats {
	elo: number | null;
	license: string | null;
	safetyRating: string | null;
	eloChange: number;
	/** Cumulative Elo change after each rated race this year. */
	eloPath: number[];
	achievements: number;
	achievementsAllTime: number;
	rarest: { name: string; holders: number; of: number } | null;
}

export async function ratingStats(
	sql: Sql,
	cfg: WrappedConfig,
	guid: string
): Promise<RatingStats | null> {
	const [d] = await sql<{ elo: number | null; license: string | null; sr: string | null }[]>`
		select coalesce(dr.elo, dd.elo)::int elo, coalesce(dr.license, dd.license) license, coalesce(dr.safety_rating, dd.safety_rating) sr
		from (select ${guid}::text g) x
		left join public.drivers dr on dr.driver_guid = x.g
		left join public.driver_data dd on dd.driver_guid = x.g`;
	const changes = await sql<{ c: number }[]>`
		select elo_change::float c from public.elo_changes
		where driver_guid = ${guid} and platform = 'AC' and date >= ${cfg.from} and date < ${cfg.until} order by date, id`;
	const [ach] = await sql<{ y: number; a: number }[]>`
		select count(*) filter (where unlocked_at >= ${cfg.from} and unlocked_at < ${cfg.until})::int y, count(*)::int a
		from public.driver_achievements where driver_guid = ${guid}`;
	const [rarest] = await sql<{ name: string; holders: number; of: number }[]>`
		select a.name, (select count(distinct x.driver_guid) from public.driver_achievements x where x.achievement_id = a.id)::int holders,
			(select count(distinct driver_guid) from public.driver_achievements)::int "of"
		from public.driver_achievements d join public.achievements a on a.id = d.achievement_id
		where d.driver_guid = ${guid} and d.unlocked_at >= ${cfg.from} and d.unlocked_at < ${cfg.until}
		order by 2, a.level desc nulls last limit 1`;
	if (!d?.elo && changes.length === 0 && !ach?.a) return null;
	let sum = 0;
	const eloPath = changes.map((c) => (sum += c.c));
	return {
		elo: d?.elo ?? null,
		license: d?.license ?? null,
		safetyRating: d?.sr ?? null,
		eloChange: Math.round(sum * 10) / 10,
		eloPath: eloPath.map((v) => Math.round(v * 10) / 10),
		achievements: ach?.y ?? 0,
		achievementsAllTime: ach?.a ?? 0,
		rarest: rarest ? { name: rarest.name, holders: rarest.holders, of: rarest.of } : null
	};
}

export interface DiscordStats {
	messages: number;
	words: number;
	replies: number;
	reactionsGiven: number;
	reactionsReceived: number;
	mentions: number;
	attachments: number;
	activeDays: number;
	longestStreak: number;
	rank: number;
	members: number;
	topChannel: { name: string; messages: number } | null;
	activeHour: number | null;
	activeWeekday: number | null;
	emojis: { emoji: string; customId: string | null; count: number }[];
	/** The member with the most replies back and forth. */
	duo: { name: string; sent: number; received: number } | null;
	/** Messages per local hour of day, 0–23. */
	hours: number[];
	mostReacted: { reactions: number; date: string; channel: string } | null;
	busiestDay: { date: string; messages: number } | null;
	channels: number;
}

export async function discordStats(
	sql: Sql,
	cfg: WrappedConfig,
	discordId: string,
	/** Name to show for another member: their driver name if linked, else Discord's. */
	nameFor: (discordId: string) => string | undefined = () => undefined
): Promise<DiscordStats | null> {
	const [member] = await sql<
		{ id: string }[]
	>`select id from discord.members where discord_id = ${discordId}`;
	if (!member) return null;
	const id = member.id;
	const [t] = await sql<
		{
			msgs: number;
			words: number;
			replies: number;
			rg: number;
			rr: number;
			mentions: number;
			att: number;
			days: number;
			streak: number;
		}[]
	>`
		select coalesce(sum(messages_sent), 0)::int msgs, coalesce(sum(words_sent), 0)::int words, coalesce(sum(replies_sent), 0)::int replies,
			coalesce(sum(reactions_given), 0)::int rg, coalesce(sum(reactions_received), 0)::int rr, coalesce(sum(mentions_received), 0)::int mentions,
			coalesce(sum(attachments_sent), 0)::int att, count(*) filter (where messages_sent > 0)::int days, coalesce(max(streak_days), 0)::int streak
		from discord.member_stats where member_id = ${id} and date >= ${cfg.discordFrom} and date < ${cfg.discordUntil}`;
	if (!t || t.msgs === 0) return null;
	const [rank] = await sql<{ rank: number; members: number }[]>`
		with x as (select member_id, sum(messages_sent) s from discord.member_stats
			where date >= ${cfg.discordFrom} and date < ${cfg.discordUntil} group by 1 having sum(messages_sent) > 0)
		select (select count(*) from x where s > ${t.msgs})::int + 1 rank, (select count(*) from x)::int members`;
	const channels = await sql<{ name: string; n: number }[]>`
		select c.name, sum(a.message_count)::int n from discord.channel_activity a join discord.channels c on c.id = a.channel_id
		where a.member_id = ${id} and a.date >= ${cfg.discordFrom} and a.date < ${cfg.discordUntil} group by 1 order by 2 desc limit 10`;
	const topChannel = channels.find((c) => !cfg.hiddenChannels.test(c.name));
	const [hour] = await sql<{ h: number }[]>`
		select extract(hour from created_at at time zone ${cfg.timeZone})::int h, count(*) from discord.messages
		where member_id = ${id} and created_at >= ${cfg.discordFrom}::date and created_at < ${cfg.discordUntil}::date group by 1 order by 2 desc limit 1`;
	const [weekday] = await sql<{ d: number }[]>`
		select extract(isodow from created_at at time zone ${cfg.timeZone})::int d, count(*) from discord.messages
		where member_id = ${id} and created_at >= ${cfg.discordFrom}::date and created_at < ${cfg.discordUntil}::date group by 1 order by 2 desc limit 1`;
	const emojis = await sql<{ emoji_name: string; emoji_id: string | null; n: number }[]>`
		select emoji_name, emoji_id, count(*)::int n from discord.reactions
		where member_id = ${id} and created_at >= ${cfg.discordFrom}::date and created_at < ${cfg.discordUntil}::date
		group by 1, 2 order by 3 desc limit 3`;
	const inWindow = (table?: string) => {
		const col = table ? sql`${sql(table)}.created_at` : sql`created_at`;
		return sql`${col} >= ${cfg.discordFrom}::date and ${col} < ${cfg.discordUntil}::date`;
	};
	const [duo] = await sql<{ discord_id: string; name: string; sent: number; received: number }[]>`
		with sent as (
			select b.member_id other, count(*) n from discord.messages a
			join discord.messages b on b.message_id = a.reply_to_message_id
			where a.member_id = ${id} and b.member_id <> ${id} and ${inWindow('a')} group by 1),
		received as (
			select a.member_id other, count(*) n from discord.messages a
			join discord.messages b on b.message_id = a.reply_to_message_id
			where b.member_id = ${id} and a.member_id <> ${id} and ${inWindow('a')} group by 1),
		pairs as (
			select coalesce(s.other, r.other) other, coalesce(s.n, 0)::int sent, coalesce(r.n, 0)::int received
			from sent s full join received r on r.other = s.other)
		select m.discord_id,
			coalesce((select h.display_name from discord.member_join_leave_history h
				where h.discord_id = m.discord_id and h.display_name is not null order by h.joined_timestamp desc nulls last limit 1), m.username) name,
			p.sent, p.received
		from pairs p join discord.members m on m.id = p.other
		where not exists (select 1 from discord.member_join_leave_history h where h.discord_id = m.discord_id and h.is_bot)
		order by p.sent + p.received desc limit 1`;
	const hourRows = await sql<{ h: number; n: number }[]>`
		select extract(hour from created_at at time zone ${cfg.timeZone})::int h, count(*)::int n
		from discord.messages where member_id = ${id} and ${inWindow()} group by 1`;
	const [reacted] = await sql<{ n: number; d: string; channel: string }[]>`
		select r.reaction_count n, to_char(b.created_at at time zone ${cfg.timeZone}, 'DD Mon') d, c.name channel
		from discord.message_reactions r join discord.messages b on b.message_id = r.message_id
		join discord.channels c on c.id = b.channel_id
		where b.member_id = ${id} and ${inWindow('b')} order by r.reaction_count desc, b.created_at limit 1`;
	const [busiest] = await sql<{ d: string; n: number }[]>`
		select to_char(date, 'DD Mon') d, messages_sent n from discord.member_stats
		where member_id = ${id} and date >= ${cfg.discordFrom} and date < ${cfg.discordUntil} order by messages_sent desc, date limit 1`;
	const [chan] = await sql<{ n: number }[]>`
		select count(distinct channel_id)::int n from discord.channel_activity
		where member_id = ${id} and date >= ${cfg.discordFrom} and date < ${cfg.discordUntil}`;
	return {
		messages: t.msgs,
		words: t.words,
		replies: t.replies,
		reactionsGiven: t.rg,
		reactionsReceived: t.rr,
		mentions: t.mentions,
		attachments: t.att,
		activeDays: t.days,
		longestStreak: t.streak,
		rank: rank!.rank,
		members: rank!.members,
		topChannel: topChannel ? { name: topChannel.name, messages: topChannel.n } : null,
		activeHour: hour?.h ?? null,
		activeWeekday: weekday?.d ?? null,
		emojis: emojis.map((e) => ({
			emoji: e.emoji_name,
			customId: e.emoji_id,
			count: e.n
		})),
		duo: duo
			? { name: nameFor(duo.discord_id) ?? duo.name, sent: duo.sent, received: duo.received }
			: null,
		hours: Array.from({ length: 24 }, (_, h) => hourRows.find((r) => r.h === h)?.n ?? 0),
		mostReacted:
			reacted && reacted.n > 0
				? { reactions: reacted.n, date: reacted.d, channel: reacted.channel }
				: null,
		busiestDay: busiest && busiest.n > 0 ? { date: busiest.d, messages: busiest.n } : null,
		channels: chan?.n ?? 0
	};
}

export interface XpStats {
	/** XP earned in the Wrapped period. */
	earned: number;
	/** Total XP before the period and at its end, with the levels they mean. */
	before: number;
	after: number;
	levelBefore: number;
	levelAfter: number;
	bySource: { source: string; xp: number }[];
	/** The single biggest XP entry of the period (a race, a championship, an achievement). */
	best: { xp: number; label: string; date: string } | null;
	/** Place among drivers by XP earned in the period (1 = most). */
	rank: number;
	drivers: number;
}

/**
 * XP and levels for the period, from the XP ledger (public.driver_xp_events, rebuilt by
 * `bun run sync:xp`). Null when the driver earned no XP in the period.
 */
export async function xpStats(
	sql: Sql,
	cfg: WrappedConfig,
	guid: string,
	level: (xp: number) => number
): Promise<XpStats | null> {
	const tz = cfg.timeZone;
	const from = sql`(${cfg.from}::date::timestamp at time zone ${tz})`;
	const until = sql`(${cfg.until}::date::timestamp at time zone ${tz})`;

	const [sums] = await sql<{ before: number; after: number }[]>`
		select coalesce(sum(xp) filter (where earned_at < ${from}), 0)::int before,
			coalesce(sum(xp) filter (where earned_at < ${until}), 0)::int after
		from driver_xp_events where driver_guid = ${guid}`;
	const before = sums?.before ?? 0;
	const after = sums?.after ?? 0;
	if (after <= before) return null;

	const bySource = await sql<{ source: string; xp: number }[]>`
		select source, sum(xp)::int xp from driver_xp_events
		where driver_guid = ${guid} and earned_at >= ${from} and earned_at < ${until}
		group by 1 order by 2 desc`;

	const [best] = await sql<{ xp: number; label: string; date: string }[]>`
		select e.xp, to_char(e.earned_at at time zone ${tz}, 'YYYY-MM-DD') date,
			case
				when e.source = 'championship' then coalesce(c.name, 'a championship')
				when e.source = 'achievement' then 'Achievement: ' || coalesce(a.name, e.achievement_key)
				when e.session_id is not null then
					coalesce(t.name, s.track_name) || case when t.year is not null then ' ' || t.year else '' end
				else 'Practice'
			end label
		from driver_xp_events e
		left join sessions s on s.id = e.session_id
		left join track_info t on t.track_name = s.track_name and t.track_config is not distinct from s.track_config
		left join championships c on c.id = e.championship_id
		left join achievements a on a.key = e.achievement_key
		where e.driver_guid = ${guid} and e.earned_at >= ${from} and e.earned_at < ${until}
		order by e.xp desc, e.earned_at
		limit 1`;

	const [place] = await sql<{ rank: number; drivers: number }[]>`
		with y as (
			select driver_guid, sum(xp) xp from driver_xp_events
			where earned_at >= ${from} and earned_at < ${until} and driver_guid ~ ${SINGLE_DRIVER}
			group by 1
		)
		select (select count(*) from y where xp > ${after - before})::int + 1 rank, count(*)::int drivers from y`;

	return {
		earned: after - before,
		before,
		after,
		levelBefore: level(before),
		levelAfter: level(after),
		bySource,
		best: best ?? null,
		rank: place?.rank ?? 1,
		drivers: place?.drivers ?? 1
	};
}
