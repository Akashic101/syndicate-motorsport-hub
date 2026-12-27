-- Track of the Day: a daily guessing game. Everyone gets the same circuit, shown as its outline,
-- and has six guesses. Drivers with a linked Steam account earn XP and leaderboard points;
-- everyone else can play too, but their guesses stay in their browser.
--
-- Nothing here is readable through the Data API: today's answer must stay secret. The website's
-- server calls it with the service role and passes on only what the player has earned so far.

insert into public.xp_rules (key, value, label, sort_order) values
	('game_finish', 10, 'Finishing the Track of the Day, solved or not', 70),
	('game_solve', 10, 'Solving the Track of the Day', 71),
	('game_spare_guess', 3, 'Per guess left over when solving it', 72),
	('game_streak_week', 50, 'Every 7th day in a row finishing it', 73);

-- ---------------------------------------------------------------------------
-- The circuits in the game: real circuits (matched on Wikidata) we have raced at, with a map.
-- Several track folders can be the same circuit; the layout raced most often is shown.
-- ---------------------------------------------------------------------------

-- Circuits to leave out, e.g. a wrong match or a map that gives the answer away. Edit it in the
-- Supabase table editor.
create table public.track_game_excluded (
	circuit_id text primary key, -- Wikidata id, as in circuits.wikidata_id
	reason text
);

create view public.track_game_circuits with (security_invoker = true) as
with raced as (
	select s.track_name, s.track_config, count(*) as races, min(s.date) as first_race
	from public.sessions s
	where s.type = 'RACE' and s.duplicate_of is null
	group by 1, 2
),
layouts as (
	select c.wikidata_id as circuit_id, c.label, c.country, c.latitude, c.longitude, c.opened,
		r.track_name, r.track_config, r.races, r.first_race,
		ti.name as track_label, case when not ti.decade then ti.year end as layout_year,
		ct.length_m, ct.map_url, ct.preview_url
	from raced r
	join public.circuits c on c.track_name = r.track_name
	left join public.track_info ti on ti.track_name = r.track_name and ti.track_config = r.track_config
	left join public.content_tracks ct on ct.track_name = r.track_name and ct.track_config = r.track_config
	where c.wikidata_id is not null and c.latitude is not null and c.longitude is not null
		and c.country is not null
		and not exists (select 1 from public.track_game_excluded x where x.circuit_id = c.wikidata_id)
),
totals as (
	select circuit_id, sum(races)::int as races, min(first_race) as first_race,
		array_agg(distinct track_label) filter (where track_label is not null) as aliases
	from layouts
	group by 1
)
select distinct on (l.circuit_id)
	l.circuit_id, coalesce(l.label, l.track_label, l.track_name) as name, t.aliases,
	l.country, l.latitude, l.longitude, l.opened, l.layout_year,
	l.track_name, l.track_config, l.length_m, l.map_url, l.preview_url, t.races, t.first_race
from layouts l
join totals t on t.circuit_id = l.circuit_id
where l.map_url is not null and l.preview_url is not null
order by l.circuit_id, l.length_m is null, l.races desc, l.track_name, l.track_config;

-- ---------------------------------------------------------------------------
-- One row per day. The facts are copied, so a later change to a track can't alter a running game.
-- ---------------------------------------------------------------------------
create table public.track_game_puzzles (
	day date primary key,
	number integer not null unique,
	circuit_id text not null,
	name text not null,
	country text not null,
	latitude double precision not null,
	longitude double precision not null,
	opened integer,
	layout_year integer,
	track_name text not null,
	track_config text not null,
	length_m integer,
	map_url text not null,
	preview_url text not null,
	races integer not null,
	first_race timestamptz not null,
	last_winner text,
	created_at timestamptz not null default now()
);

create table public.track_game_plays (
	day date not null references public.track_game_puzzles (day) on delete cascade,
	driver_guid text not null,
	guesses text[] not null default '{}' check (cardinality(guesses) <= 6),
	solved boolean not null default false,
	started_at timestamptz not null default now(),
	finished_at timestamptz,
	primary key (day, driver_guid)
);
create index track_game_plays_driver_idx on public.track_game_plays (driver_guid, day);

-- The game's day changes at midnight in Germany.
create or replace function public.track_game_day()
returns date
language sql
stable
set search_path = ''
as $$
	select (now() at time zone 'Europe/Berlin')::date;
$$;

-- Today's puzzle, picked by the first visitor of the day: a random circuit among those that have
-- not been used, or else the one used longest ago. No row when there are no circuits.
create or replace function public.track_game_today()
returns setof public.track_game_puzzles
language plpgsql
security definer
set search_path = ''
as $$
declare
	today date := public.track_game_day();
begin
	if not exists (select 1 from public.track_game_puzzles p where p.day = today) then
		-- One visitor picks; the others wait and then find the row.
		perform pg_advisory_xact_lock(hashtext('track_game_today'));
		insert into public.track_game_puzzles (day, number, circuit_id, name, country, latitude,
			longitude, opened, layout_year, track_name, track_config, length_m, map_url, preview_url,
			races, first_race, last_winner)
		select today, (select coalesce(max(p.number), 0) + 1 from public.track_game_puzzles p),
			c.circuit_id, c.name, c.country, c.latitude, c.longitude, c.opened, c.layout_year,
			c.track_name, c.track_config, c.length_m, c.map_url, c.preview_url, c.races, c.first_race,
			(
				select r.driver_name
				from public.sessions s
				join public.circuits o on o.track_name = s.track_name and o.wikidata_id = c.circuit_id
				join public.results r on r.session_id = s.id and r.position = 1 and not r.disqualified
				where s.type = 'RACE' and s.duplicate_of is null
				order by s.date desc
				limit 1
			)
		from public.track_game_circuits c
		order by (select max(p.day) from public.track_game_puzzles p where p.circuit_id = c.circuit_id)
			nulls first, random()
		limit 1
		on conflict (day) do nothing;
	end if;
	return query select * from public.track_game_puzzles p where p.day = today;
end;
$$;

-- Adds a driver's guess to today's game and returns all their guesses. Guesses after the end,
-- repeated ones and ones for another day change nothing.
create or replace function public.track_game_guess(p_guid text, p_day date, p_circuit text)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
	answer text := (select p.circuit_id from public.track_game_puzzles p where p.day = p_day);
	result text[];
begin
	if answer is not null and p_day = public.track_game_day()
		and exists (select 1 from public.track_game_circuits c where c.circuit_id = p_circuit
			union all select 1 where p_circuit = answer) then
		insert into public.track_game_plays (day, driver_guid) values (p_day, p_guid)
		on conflict do nothing;
		update public.track_game_plays g
		set guesses = g.guesses || p_circuit,
			solved = p_circuit = answer,
			finished_at = case when p_circuit = answer or cardinality(g.guesses) = 5 then now() end
		where g.day = p_day and g.driver_guid = p_guid
			and g.finished_at is null and p_circuit <> all (g.guesses);
	end if;
	select g.guesses into result from public.track_game_plays g
	where g.day = p_day and g.driver_guid = p_guid;
	return coalesce(result, '{}');
end;
$$;

-- ---------------------------------------------------------------------------
-- Finished games with points (6 for one guess … 1 for six, 0 when not solved), the day of the
-- streak it was, and XP. The XP ledger and the leaderboard both read this.
-- ---------------------------------------------------------------------------
create view public.track_game_results with (security_invoker = true) as
with rules as (
	select max(value) filter (where key = 'game_finish') as finish,
		max(value) filter (where key = 'game_solve') as solve,
		max(value) filter (where key = 'game_spare_guess') as spare,
		max(value) filter (where key = 'game_streak_week') as week
	from public.xp_rules
),
-- Days in a row share the same "day minus row number".
finished as (
	select g.day, g.driver_guid, g.solved, cardinality(g.guesses) as guesses, g.finished_at,
		g.day - row_number() over (partition by g.driver_guid order by g.day)::int as run
	from public.track_game_plays g
	where g.finished_at is not null
),
streaks as (
	select f.*, row_number() over (partition by f.driver_guid, f.run order by f.day)::int as streak
	from finished f
)
select s.day, s.driver_guid, s.solved, s.guesses, s.finished_at, s.streak,
	case when s.solved then 7 - s.guesses else 0 end as points,
	coalesce(r.finish, 0)
		+ case when s.solved then coalesce(r.solve, 0) + (6 - s.guesses) * coalesce(r.spare, 0) else 0 end
		+ case when s.streak % 7 = 0 then coalesce(r.week, 0) else 0 end as xp
from streaks s
cross join rules r;

-- The leaderboard from a day on (null: all time). Drivers with a private profile are left out.
create or replace function public.track_game_board(p_from date, p_limit integer default 50)
returns table (
	place integer, driver_guid text, name text, has_page boolean, points integer, played integer,
	solved integer, avg_guesses numeric, current_streak integer, best_streak integer
)
language sql
stable
security definer
set search_path = ''
as $$
	with streaks as (
		select r.driver_guid, max(r.streak) as best,
			-- Still running when today's or yesterday's game was finished.
			coalesce(max(r.streak) filter (where r.day = l.last_day and l.last_day >= public.track_game_day() - 1), 0) as current
		from public.track_game_results r
		join (select x.driver_guid, max(x.day) as last_day from public.track_game_results x group by 1) l
			on l.driver_guid = r.driver_guid
		group by 1
	),
	scores as (
		select r.driver_guid, sum(r.points)::int as points, count(*)::int as played,
			count(*) filter (where r.solved)::int as solved,
			round(avg(r.guesses) filter (where r.solved), 1) as avg_guesses
		from public.track_game_results r
		where p_from is null or r.day >= p_from
		group by 1
	)
	select rank() over (order by s.points desc, s.avg_guesses nulls last)::int, s.driver_guid,
		coalesce(nullif(ds.display_name, ''), d.name, 'Syndicate member'), d.guid is not null,
		s.points, s.played, s.solved, s.avg_guesses, k.current, k.best
	from scores s
	join streaks k on k.driver_guid = s.driver_guid
	left join public.drivers d on d.guid = s.driver_guid
	left join public.driver_settings ds on ds.steam_guid = s.driver_guid
	where coalesce(ds.profile_public, true)
	order by 1, 3
	limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- XP: a source of its own, next to races, championships and the rest.
-- ---------------------------------------------------------------------------
alter table public.driver_xp_events drop constraint driver_xp_events_source_check;
alter table public.driver_xp_events add constraint driver_xp_events_source_check
	check (source in ('race', 'practice', 'championship', 'achievement', 'community', 'game'));
alter table public.driver_levels add column game_xp integer not null default 0;

-- As in 20261222000000_driver_levels.sql, plus the minigames.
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

	-- Minigames ----------------------------------------------------------------
	insert into public.driver_xp_events (driver_guid, source, ref, xp, earned_at, detail)
	select r.driver_guid, 'game', 'track-' || r.day, r.xp, r.finished_at,
		jsonb_build_object('solved', r.solved, 'guesses', r.guesses, 'streak', r.streak)
	from public.track_game_results r
	where r.xp > 0;

	-- Totals and levels ----------------------------------------------------------
	delete from public.driver_levels;
	insert into public.driver_levels (driver_guid, xp, level, race_xp, practice_xp, championship_xp,
		achievement_xp, community_xp, game_xp)
	select driver_guid, sum(xp)::int, public.xp_level(sum(xp)::bigint),
		coalesce(sum(xp) filter (where source = 'race'), 0)::int,
		coalesce(sum(xp) filter (where source = 'practice'), 0)::int,
		coalesce(sum(xp) filter (where source = 'championship'), 0)::int,
		coalesce(sum(xp) filter (where source = 'achievement'), 0)::int,
		coalesce(sum(xp) filter (where source = 'community'), 0)::int,
		coalesce(sum(xp) filter (where source = 'game'), 0)::int
	from public.driver_xp_events
	group by driver_guid;
	get diagnostics rows = row_count;
	return rows;
end;
$$;

-- ---------------------------------------------------------------------------
-- Access: the service role only.
-- ---------------------------------------------------------------------------
alter table public.track_game_excluded enable row level security;
alter table public.track_game_puzzles enable row level security;
alter table public.track_game_plays enable row level security;
revoke all on public.track_game_excluded, public.track_game_puzzles, public.track_game_plays,
	public.track_game_circuits, public.track_game_results from anon, authenticated;
grant select on public.track_game_excluded, public.track_game_puzzles, public.track_game_plays,
	public.track_game_circuits, public.track_game_results to service_role;

revoke execute on function public.track_game_day(), public.track_game_today(),
	public.track_game_guess(text, date, text), public.track_game_board(date, integer)
	from public, anon, authenticated;
grant execute on function public.track_game_day(), public.track_game_today(),
	public.track_game_guess(text, date, text), public.track_game_board(date, integer)
	to service_role;

-- A private profile keeps its game results private in the XP ledger too; ratings as before.
drop policy if exists "public read" on public.driver_xp_events;
create policy "public read" on public.driver_xp_events for select to anon, authenticated
	using (
		driver_guid = public.current_steam_guid()
		or case
			when source = 'community' and ref like 'rating-%'
				then public.rating_is_public(session_id, driver_guid)
			when source = 'game' then not exists (
				select 1 from public.driver_settings ds
				where ds.steam_guid = driver_guid and not ds.profile_public
			)
			else true
		end
	);
