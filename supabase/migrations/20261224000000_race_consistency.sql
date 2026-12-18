-- Race consistency, as simresults.net shows it (src/lib/consistency.ts), stored per result by
-- the scrape, and an automatic achievement rule for it: "consistency" = the driver's best
-- consistency in a race they finished (at least one lap, not disqualified). Its threshold is in
-- hundredths of a percent: 9950 = 99.50%.

alter table public.results add column if not exists consistency_pct numeric(5, 2);

alter table public.achievements drop constraint if exists achievements_rule_check;
alter table public.achievements add constraint achievements_rule_check
	check (rule in ('races', 'wins', 'podiums', 'clean_laps', 'tracks', 'cars', 'safety', 'consistency'));

-- As before, plus the consistency rule.
create or replace function public.achievement_candidates()
returns table (driver_guid text, achievement_key text, value bigint)
language sql
stable
security definer
set search_path = ''
as $$
	with variety as (
		-- different tracks (circuits, any layout) and cars raced
		select r.driver_guid, count(distinct s.track_name) as tracks, count(distinct r.car_model) as cars
		from public.results r
		join public.sessions s on s.id = r.session_id and s.duplicate_of is null and s.type = 'RACE'
		where r.driver_guid is not null and r.driver_guid <> ''
		group by r.driver_guid
	),
	consistency as (
		-- best consistency in a finished race, in hundredths of a percent
		select r.driver_guid, max(round(r.consistency_pct * 100))::bigint as consistency
		from public.results r
		join public.sessions s on s.id = r.session_id and s.duplicate_of is null and s.type = 'RACE'
		where r.driver_guid is not null and r.driver_guid <> ''
			and r.consistency_pct is not null and r.num_laps > 0 and not r.disqualified
		group by r.driver_guid
	),
	stats as (
		select
			ds.guid as driver_guid,
			ds.races,
			ds.wins,
			ds.podiums,
			ds.clean_laps,
			coalesce(v.tracks, 0) as tracks,
			coalesce(v.cars, 0) as cars,
			case dr.safety_rating when 'S' then 4 when 'A' then 3 when 'B' then 2 when 'C' then 1 else 0 end as safety,
			coalesce(c.consistency, 0) as consistency
		from public.driver_stats ds
		left join variety v on v.driver_guid = ds.guid
		left join consistency c on c.driver_guid = ds.guid
		left join public.driver_ratings dr on dr.driver_guid = ds.guid
		where ds.races > 0 or dr.driver_guid is not null
	),
	counted as (
		select s.driver_guid, a.key, a.threshold,
			case a.rule
				when 'races' then s.races
				when 'wins' then s.wins
				when 'podiums' then s.podiums
				when 'clean_laps' then s.clean_laps
				when 'tracks' then s.tracks
				when 'cars' then s.cars
				when 'safety' then s.safety
				when 'consistency' then s.consistency
			end::bigint as value
		from stats s
		join public.achievements a on a.rule is not null
	)
	select c.driver_guid, c.key, c.value
	from counted c
	where c.value >= c.threshold
		and not exists (
			select 1 from public.driver_achievements da
			where da.driver_guid = c.driver_guid and da.achievement_key = c.key
		)
		and not exists (
			select 1 from public.driver_achievement_revocations rv
			where rv.driver_guid = c.driver_guid and rv.achievement_key = c.key
		);
$$;

revoke execute on function public.achievement_candidates() from public, anon, authenticated;
grant execute on function public.achievement_candidates() to service_role;

-- "Consistency is key" (finish a race at 99.50% or more) is now automatic. edited_at keeps
-- sync:legacy from turning it back into a by-hand achievement.
update public.achievements
set rule = 'consistency', threshold = 9950, edited_at = now(), edited_by = 'race consistency migration'
where key = 'consistency';
