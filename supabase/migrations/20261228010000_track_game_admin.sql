-- Track of the Day: resetting the game and changing today's track from /admin/track-of-the-day.

-- A new id whenever today's game starts afresh. Guests' guesses (kept in their browser) and the
-- cached map belong to a round, not to a day, so neither survives a reset.
alter table public.track_game_puzzles
	add column round uuid not null default gen_random_uuid() unique;

-- Creates today's puzzle: the given circuit, or a random one among those that have not been used,
-- or else the one used longest ago. `p_avoid` is only picked when there is nothing else.
create or replace function public.track_game_create(p_number integer, p_circuit text, p_avoid text)
returns void
language sql
volatile
set search_path = ''
as $$
	insert into public.track_game_puzzles (day, number, circuit_id, name, country, latitude,
		longitude, opened, layout_year, track_name, track_config, length_m, map_url, preview_url,
		races, first_race, last_winner)
	select public.track_game_day(), p_number,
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
	where p_circuit is null or c.circuit_id = p_circuit
	order by c.circuit_id is not distinct from p_avoid,
		(select max(p.day) from public.track_game_puzzles p where p.circuit_id = c.circuit_id)
			nulls first,
		random()
	limit 1
	on conflict (day) do nothing;
$$;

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
		if not exists (select 1 from public.track_game_puzzles p where p.day = today) then
			perform public.track_game_create(
				(select coalesce(max(p.number), 0) + 1 from public.track_game_puzzles p), null, null);
		end if;
	end if;
	return query select * from public.track_game_puzzles p where p.day = today;
end;
$$;

-- Gives today another track (null: a random one) under the same number. Today's guesses are
-- deleted, because they were for the old track.
create or replace function public.track_game_change(p_circuit text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	old public.track_game_puzzles;
begin
	perform pg_advisory_xact_lock(hashtext('track_game_today'));
	if p_circuit is not null
		and not exists (select 1 from public.track_game_circuits c where c.circuit_id = p_circuit) then
		raise exception 'Unknown circuit';
	end if;
	delete from public.track_game_puzzles p where p.day = public.track_game_day() returning * into old;
	perform public.track_game_create(
		coalesce(old.number, (select coalesce(max(p.number), 0) + 1 from public.track_game_puzzles p)),
		p_circuit, old.circuit_id);
end;
$$;

-- What to reset:
--   round  today's guesses; the track and the number stay
--   board  every result ever, today's guesses included; the track and the number stay
--   all    everything: a new track as puzzle #1
-- XP from deleted results goes with the next refresh_driver_xp().
create or replace function public.track_game_reset(p_what text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	today date := public.track_game_day();
	old text;
begin
	perform pg_advisory_xact_lock(hashtext('track_game_today'));
	if p_what = 'round' then
		delete from public.track_game_plays g where g.day = today;
	elsif p_what = 'board' then
		delete from public.track_game_plays g where true;
	elsif p_what = 'all' then
		old := (select p.circuit_id from public.track_game_puzzles p where p.day = today);
		delete from public.track_game_puzzles p where true; -- the results go with them
		perform public.track_game_create(1, null, old);
	else
		raise exception 'Unknown reset';
	end if;
	update public.track_game_puzzles p set round = gen_random_uuid() where p.day = today;
end;
$$;

revoke execute on function public.track_game_create(integer, text, text),
	public.track_game_change(text), public.track_game_reset(text)
	from public, anon, authenticated;
grant execute on function public.track_game_change(text), public.track_game_reset(text) to service_role;
revoke execute on function public.track_game_create(integer, text, text) from service_role;
