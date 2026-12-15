-- Driver levels: XP earned by driving, championships, achievements and the community.
--
-- Level measures experience, next to the existing Elo (pace) and safety rating (cleanliness).
-- XP is never taken away. The whole ledger is recalculated from the stored results by
-- refresh_driver_xp() (scraper/xp.ts, after the scrape and the championship sync), so a
-- changed value in xp_rules applies to all history on the next run.
--
-- Level L needs 60 × (L − 1)^1.8 XP in total; there is no top level. src/lib/levels.ts
-- has the same formula for the website.

-- ---------------------------------------------------------------------------
-- What everything is worth. Change a value here; the next refresh applies it everywhere.
-- ---------------------------------------------------------------------------
create table public.xp_rules (
	key text primary key,
	value integer not null check (value >= 0),
	label text not null,
	sort_order smallint not null default 0
);

insert into public.xp_rules (key, value, label, sort_order) values
	-- Races. A race counts with at least race_min_drivers starters and race_min_minutes.
	('race_finish', 100, 'Finishing a race (classified)', 10),
	('race_start', 40, 'Starting a race without being classified', 11),
	('race_minute', 2, 'Per minute driven in a race', 12),
	('race_minutes_max', 120, 'Most minutes counted per race (a limit, not XP)', 13),
	('race_beaten', 5, 'Per driver beaten at the finish', 14),
	('race_win', 100, 'Race win', 15),
	('race_p2', 60, 'Second place', 16),
	('race_p3', 40, 'Third place', 17),
	('race_fastest_lap', 20, 'Fastest lap of the race', 18),
	('race_clean', 75, 'Clean race (classified, no contact with another car)', 19),
	('race_pole', 30, 'Pole position (qualifying win)', 20),
	('race_min_drivers', 3, 'Fewest starters for a race or qualifying to count (a limit)', 21),
	('race_min_minutes', 10, 'Shortest race that counts, in minutes (a limit)', 22),
	('race_classified_pct', 75, 'Classified: at least this % of the winner''s laps (a limit)', 23),
	-- Practice and qualifying laps
	('practice_clean_lap', 1, 'Per clean lap in practice or qualifying', 30),
	('practice_daily_max', 100, 'Most practice XP per day (a limit)', 31),
	-- Championships (the same for every field size)
	('champ_round', 150, 'Per championship round started', 40),
	('champ_p1', 3000, 'Champion (per class)', 41),
	('champ_p2', 2000, 'Second in the championship', 42),
	('champ_p3', 1500, 'Third in the championship', 43),
	('champ_top_quarter', 1000, 'Top quarter of the final standings', 44),
	('champ_finished', 500, 'Finished the season (started 75% of the rounds)', 45),
	('special_finished', 500, 'Finished a one-off special event', 46),
	-- Achievements
	('ach_level_1', 200, 'Achievement, level 1 (bronze)', 50),
	('ach_level_2', 375, 'Achievement, level 2', 51),
	('ach_level_3', 750, 'Achievement, level 3', 52),
	('ach_level_4', 1500, 'Achievement, level 4 (hardest)', 53),
	('ach_special', 750, 'Special achievement (awarded by hand)', 54),
	-- Community
	('community_rating', 20, 'Rating a race you drove', 60),
	('community_profile', 100, 'Filling in your public profile (once)', 61);

-- ---------------------------------------------------------------------------
-- The ledger: one row per thing that earned XP. Rebuilt in full by refresh_driver_xp().
-- ---------------------------------------------------------------------------
create table public.driver_xp_events (
	driver_guid text not null,
	source text not null check (source in ('race', 'practice', 'championship', 'achievement', 'community')),
	ref text not null, -- unique per driver and source: 'race-123', 'pole-456', '2026-12-14', …
	xp integer not null check (xp > 0),
	earned_at timestamptz not null,
	session_id bigint references public.sessions (id) on delete cascade,
	championship_id bigint references public.championships (id) on delete cascade,
	achievement_key text,
	-- What the XP is made of, e.g. {"finish": 100, "minutes": 60, "beaten": 35, "clean": 75}
	detail jsonb not null default '{}',
	primary key (driver_guid, source, ref)
);
create index driver_xp_events_recent_idx on public.driver_xp_events (driver_guid, earned_at desc);
create index driver_xp_events_session_idx on public.driver_xp_events (session_id) where session_id is not null;

-- One row per driver with XP: the total, the level and the share of each source.
create table public.driver_levels (
	driver_guid text primary key,
	xp integer not null,
	level integer not null,
	race_xp integer not null default 0,
	practice_xp integer not null default 0,
	championship_xp integer not null default 0,
	achievement_xp integer not null default 0,
	community_xp integer not null default 0,
	updated_at timestamptz not null default now()
);
create index driver_levels_xp_idx on public.driver_levels (xp desc);

-- ---------------------------------------------------------------------------
-- The level for an XP total: the highest L with 60 × (L − 1)^1.8 ≤ xp.
-- ---------------------------------------------------------------------------
create or replace function public.xp_level(xp bigint)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
	l integer := floor(power(greatest(xp, 0) / 60.0, 1 / 1.8))::integer + 1;
begin
	-- The power() estimate can be one off at the boundaries; settle it exactly.
	while 60 * power(l, 1.8) <= xp loop
		l := l + 1;
	end loop;
	while l > 1 and 60 * power(l - 1, 1.8) > xp loop
		l := l - 1;
	end loop;
	return l;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rebuilds the ledger and the levels from results, championships, achievements and the
-- community tables. Runs in one transaction, so readers never see a half-built ledger.
-- ---------------------------------------------------------------------------
create or replace function public.refresh_driver_xp()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	cfg jsonb := (select jsonb_object_agg(key, value) from public.xp_rules);
	rows integer;
begin
	delete from public.driver_xp_events;

	-- Races ------------------------------------------------------------------
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, session_id, detail)
	with sessions as (
		select id, date from public.sessions where type = 'RACE' and duplicate_of is null
	),
	-- A driver can appear twice in one race (car swap): keep their better result.
	res as (
		select distinct on (r.session_id, r.driver_guid)
			r.session_id, r.driver_guid, r.position, r.num_laps, r.disqualified, r.best_lap_ms, s.date
		from public.results r
		join sessions s on s.id = r.session_id
		where r.driver_guid is not null and r.num_laps > 0
		order by r.session_id, r.driver_guid, r.position
	),
	driven as (
		select l.session_id, l.driver_guid, sum(l.lap_time_ms) as ms
		from public.laps l
		join sessions s on s.id = l.session_id
		where l.driver_guid is not null
		group by 1, 2
	),
	field as (
		select session_id,
			count(*) as starters,
			max(num_laps) as lead_laps,
			min(best_lap_ms) filter (where not disqualified) as fastest
		from res
		group by 1
	),
	counted as (
		select f.session_id
		from field f
		where f.starters >= (cfg ->> 'race_min_drivers')::int
			and (select max(d.ms) from driven d where d.session_id = f.session_id)
				>= (cfg ->> 'race_min_minutes')::int * 60000
	),
	scored as (
		select res.*, f.starters, f.fastest,
			coalesce(d.ms, 0) as ms,
			not res.disqualified
				and res.num_laps * 100 >= f.lead_laps * (cfg ->> 'race_classified_pct')::int as classified,
			row_number() over (partition by res.session_id order by res.position) as place,
			not exists (
				select 1 from public.events e
				where e.session_id = res.session_id and e.driver_guid = res.driver_guid
					and e.type = 'COLLISION_WITH_CAR' and not coalesce(e.after_session_end, false)
			) as no_contact
		from res
		join counted c on c.session_id = res.session_id
		join field f on f.session_id = res.session_id
		left join driven d on d.session_id = res.session_id and d.driver_guid = res.driver_guid
	),
	parts as (
		select *,
			case when classified then (cfg ->> 'race_finish')::int else (cfg ->> 'race_start')::int end as p_finish,
			floor(least(ms / 60000.0, (cfg ->> 'race_minutes_max')::int))::int * (cfg ->> 'race_minute')::int as p_minutes,
			case when classified then (starters - place)::int * (cfg ->> 'race_beaten')::int else 0 end as p_beaten,
			case when not classified then 0
				when place = 1 then (cfg ->> 'race_win')::int
				when place = 2 then (cfg ->> 'race_p2')::int
				when place = 3 then (cfg ->> 'race_p3')::int
				else 0 end as p_podium,
			case when not disqualified and best_lap_ms = fastest then (cfg ->> 'race_fastest_lap')::int else 0 end as p_fastest,
			case when classified and no_contact then (cfg ->> 'race_clean')::int else 0 end as p_clean
		from scored
	)
	select driver_guid, 'race', 'race-' || session_id,
		p_finish + p_minutes + p_beaten + p_podium + p_fastest + p_clean,
		date, session_id,
		jsonb_strip_nulls(jsonb_build_object(
			'finish', nullif(p_finish, 0), 'classified', classified, 'place', place,
			'minutes', nullif(p_minutes, 0), 'beaten', nullif(p_beaten, 0),
			'podium', nullif(p_podium, 0), 'fastest_lap', nullif(p_fastest, 0), 'clean', nullif(p_clean, 0)
		))
	from parts
	where p_finish + p_minutes + p_beaten + p_podium + p_fastest + p_clean > 0;

	-- Pole positions: winning a qualifying with enough drivers --------------------
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, session_id, detail)
	select r1.driver_guid, 'race', 'pole-' || s.id, (cfg ->> 'race_pole')::int, s.date, s.id,
		jsonb_build_object('pole', (cfg ->> 'race_pole')::int)
	from public.sessions s
	join public.results r1 on r1.session_id = s.id and r1.position = 1
	where s.type = 'QUALIFY' and s.duplicate_of is null
		and r1.driver_guid is not null and r1.best_lap_ms is not null
		and (cfg ->> 'race_pole')::int > 0
		and (select count(*) from public.results x where x.session_id = s.id and x.best_lap_ms is not null)
			>= (cfg ->> 'race_min_drivers')::int;

	-- Practice and qualifying: clean laps, capped per driver and day -----------------
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, detail)
	select l.driver_guid, 'practice', to_char(s.date at time zone 'UTC', 'YYYY-MM-DD'),
		least(count(*) * (cfg ->> 'practice_clean_lap')::int, (cfg ->> 'practice_daily_max')::int)::int,
		max(s.date),
		jsonb_build_object('clean_laps', count(*))
	from public.laps l
	join public.sessions s on s.id = l.session_id
	where s.type in ('PRACTICE', 'QUALIFY') and s.duplicate_of is null
		and l.driver_guid is not null and l.cuts = 0
	group by l.driver_guid, to_char(s.date at time zone 'UTC', 'YYYY-MM-DD')
	having least(count(*) * (cfg ->> 'practice_clean_lap')::int, (cfg ->> 'practice_daily_max')::int) > 0;

	-- Championships ------------------------------------------------------------
	-- Rounds count as they are raced; the finishing bonus once the championship is finished.
	-- A one-off special (a single round) earns the special bonus instead of standings bonuses.
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, championship_id, detail)
	with sizes as (
		select championship_id, class_id, count(*) as drivers
		from public.championship_standings group by 1, 2
	),
	st as (
		select s.driver_guid, s.championship_id, c.status,
			coalesce(c.round_count, 1) as rounds,
			-- Over all classes the driver entered: their best standing and most starts.
			min(s.standing) as standing,
			bool_or(s.standing <= greatest(3, ceil(z.drivers * 0.25))) as top_quarter,
			least(max(s.starts), coalesce(max(c.round_count), max(s.starts)))::int as starts,
			coalesce(max(c.end_date)::timestamptz, max(c.updated_at)) as earned_at
		from public.championship_standings s
		join public.championships c on c.id = s.championship_id
		join sizes z on z.championship_id = s.championship_id and z.class_id = s.class_id
		group by 1, 2, 3, 4
	),
	parts as (
		select *,
			starts * (cfg ->> 'champ_round')::int as p_rounds,
			case when status <> 'finished' or starts = 0 then 0
				when rounds <= 1 then (cfg ->> 'special_finished')::int
				when standing = 1 then (cfg ->> 'champ_p1')::int
				when standing = 2 then (cfg ->> 'champ_p2')::int
				when standing = 3 then (cfg ->> 'champ_p3')::int
				when top_quarter then (cfg ->> 'champ_top_quarter')::int
				when starts * 100 >= rounds * 75 then (cfg ->> 'champ_finished')::int
				else 0 end as p_result
		from st
	)
	select driver_guid, 'championship', 'championship-' || championship_id, p_rounds + p_result,
		earned_at, championship_id,
		jsonb_strip_nulls(jsonb_build_object(
			'rounds', nullif(p_rounds, 0), 'starts', starts, 'standing', standing,
			'result', nullif(p_result, 0), 'special', rounds <= 1
		))
	from parts
	where p_rounds + p_result > 0;

	-- Achievements -------------------------------------------------------------
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, achievement_key, detail)
	select da.driver_guid, 'achievement', da.achievement_key, x.xp, da.unlocked_at, da.achievement_key,
		jsonb_build_object('level', a.level)
	from public.driver_achievements da
	join public.achievements a on a.key = da.achievement_key
	cross join lateral (
		select case when a.category = 'special' then (cfg ->> 'ach_special')::int
			else (cfg ->> ('ach_level_' || a.level))::int end as xp
	) x
	where x.xp > 0;

	-- Community ----------------------------------------------------------------
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, session_id, detail)
	select rr.driver_guid, 'community', 'rating-' || rr.session_id, (cfg ->> 'community_rating')::int,
		rr.updated_at, rr.session_id, '{"rating": true}'
	from public.race_ratings rr
	where (cfg ->> 'community_rating')::int > 0;

	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, detail)
	select ds.steam_guid, 'community', 'profile', (cfg ->> 'community_profile')::int,
		coalesce(ds.updated_at, now()), '{"profile": true}'
	from public.driver_settings ds
	where (cfg ->> 'community_profile')::int > 0
		and (ds.bio is not null or ds.youtube is not null or ds.twitch is not null
			or ds.bluesky is not null or ds.hardware is not null);

	-- Totals and levels ----------------------------------------------------------
	delete from public.driver_levels;
	insert into public.driver_levels (driver_guid, xp, level, race_xp, practice_xp, championship_xp,
		achievement_xp, community_xp)
	select driver_guid, sum(xp)::int, public.xp_level(sum(xp)::bigint),
		coalesce(sum(xp) filter (where source = 'race'), 0)::int,
		coalesce(sum(xp) filter (where source = 'practice'), 0)::int,
		coalesce(sum(xp) filter (where source = 'championship'), 0)::int,
		coalesce(sum(xp) filter (where source = 'achievement'), 0)::int,
		coalesce(sum(xp) filter (where source = 'community'), 0)::int
	from public.driver_xp_events
	group by driver_guid;
	get diagnostics rows = row_count;
	return rows;
end;
$$;

revoke execute on function public.refresh_driver_xp() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Everyone can read levels and XP (they come from public results); only the refresh writes.
-- ---------------------------------------------------------------------------
alter table public.xp_rules enable row level security;
alter table public.driver_xp_events enable row level security;
alter table public.driver_levels enable row level security;
create policy "public read" on public.xp_rules for select to anon, authenticated using (true);
create policy "public read" on public.driver_xp_events for select to anon, authenticated using (true);
create policy "public read" on public.driver_levels for select to anon, authenticated using (true);
revoke all on public.xp_rules, public.driver_xp_events, public.driver_levels from anon, authenticated;
grant select on public.xp_rules, public.driver_xp_events, public.driver_levels to anon, authenticated;
