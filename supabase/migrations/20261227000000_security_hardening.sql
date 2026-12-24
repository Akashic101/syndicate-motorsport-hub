-- Security hardening after the December 2026 audit. Everything here is about what anon and
-- authenticated clients can read straight from the Data API (the anon key is public by
-- design, so the website's own checks protect nothing on their own).

-- ---------------------------------------------------------------------------
-- 1. Private race ratings must not be traceable to their driver.
--    The XP ledger had one public row per rating (driver, session, earned_at = the rating's
--    updated_at), and race_ratings_public showed updated_at for private ratings too, so the
--    two could be matched to the microsecond.
-- ---------------------------------------------------------------------------

-- Whether a driver's rating of a session is public. Owner rights: race_ratings itself is
-- readable only by its author.
create or replace function public.rating_is_public(p_session_id bigint, p_driver_guid text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(
		(select rr.public from public.race_ratings rr
		 where rr.session_id = p_session_id and rr.driver_guid = p_driver_guid),
		false
	);
$$;

revoke execute on function public.rating_is_public(bigint, text) from public;
grant execute on function public.rating_is_public(bigint, text) to anon, authenticated;

-- XP for rating a race: visible to the driver themselves, and to everyone only when the
-- rating itself is public. All other XP stays public as before.
drop policy if exists "public read" on public.driver_xp_events;
create policy "public read" on public.driver_xp_events for select to anon, authenticated
	using (
		not (source = 'community' and ref like 'rating-%')
		or driver_guid = public.current_steam_guid()
		or public.rating_is_public(session_id, driver_guid)
	);

-- Same columns as before; updated_at only for public ratings.
create or replace view public.race_ratings_public as
select
	rr.session_id,
	rr.public,
	case when rr.public then rr.driver_guid end as driver_guid,
	case when rr.public then coalesce(nullif(ds.display_name, ''), d.name) end as driver_name,
	case when rr.public then rr.car_model end as car_model,
	rr.car_fun,
	rr.car_quality,
	rr.track_fun,
	rr.track_quality,
	rr.clean_racing,
	case when rr.public then rr.comment end as comment,
	case when rr.public then rr.updated_at end as updated_at
from public.race_ratings rr
left join public.drivers d on d.guid = rr.driver_guid
left join public.driver_settings ds on ds.steam_guid = rr.driver_guid;

-- ---------------------------------------------------------------------------
-- 2. A hidden profile (profile_public = false) hides its details in the database too, not
--    only on the website. Name, nation and the switches stay readable (results, live timing
--    and link previews use them); bio, channels, hardware and pins only through
--    driver_profiles, which shows them for public profiles and to the driver themselves.
-- ---------------------------------------------------------------------------
revoke select on public.driver_settings from anon, authenticated;
grant select (steam_guid, display_name, nation, profile_public, list_as_supporter, wrapped_shared, updated_at)
	on public.driver_settings to anon, authenticated;

create view public.driver_profiles with (security_barrier = true) as
select
	ds.steam_guid,
	ds.bio,
	ds.youtube,
	ds.twitch,
	ds.bluesky,
	ds.show_steam,
	ds.hardware,
	ds.pinned_achievements,
	ds.pinned_trophies
from public.driver_settings ds
where ds.profile_public or ds.steam_guid = public.current_steam_guid();

revoke all on public.driver_profiles from anon, authenticated;
grant select on public.driver_profiles to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Hidden achievements stay secret until someone has unlocked one. Once a driver holds
--    it, it shows on their public profile anyway.
-- ---------------------------------------------------------------------------
drop policy if exists "public read" on public.achievements;
create policy "public read" on public.achievements for select to anon, authenticated
	using (
		not hidden
		or exists (select 1 from public.driver_achievements da where da.achievement_key = achievements.key)
	);

-- ---------------------------------------------------------------------------
-- 4. Moderators' names (who edited or awarded what) are for the admin pages only, which
--    read with the service role.
-- ---------------------------------------------------------------------------
revoke select on public.achievements from anon, authenticated;
grant select (key, name, description, category, level, hidden, rule, threshold, icon_url,
	sort_order, legacy_id, created_at, edited_at)
	on public.achievements to anon, authenticated;

revoke select on public.driver_achievements from anon, authenticated;
grant select (driver_guid, achievement_key, unlocked_at, source)
	on public.driver_achievements to anon, authenticated;

revoke select on public.circuits from anon, authenticated;
grant select (track_name, wikidata_id, match_source, label, summary, opened, country, location,
	latitude, longitude, website, wikipedia_url, racingcircuits_url, image_url, image_page_url,
	image_credit, image_license, synced_at, updated_at)
	on public.circuits to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. driver_trophies still had Supabase's default grants (not usable, but not intended).
-- ---------------------------------------------------------------------------
revoke all on public.driver_trophies from anon, authenticated;
grant select on public.driver_trophies to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Bucket limits hold even when a script created the bucket first (the earlier
--    migrations skipped existing buckets). No SVG or HTML anywhere: those would run script
--    on the storage domain.
-- ---------------------------------------------------------------------------
do $migration$
begin
	if not exists (select 1 from pg_namespace where nspname = 'storage') then
		return;
	end if;

	insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit) values
		('achievements', 'achievements', true, array['image/webp', 'image/png'], 1048576),
		('posters', 'posters', true, array['image/webp', 'image/jpeg', 'image/png'], 5242880),
		('trophies', 'trophies', true, array['model/gltf-binary'], 20971520),
		('wrapped', 'wrapped', false, array['image/webp', 'application/json'], 5242880)
	on conflict (id) do update set
		public = excluded.public,
		allowed_mime_types = excluded.allowed_mime_types,
		file_size_limit = excluded.file_size_limit;

	-- The catalogue bucket is created by scraper/content.ts; tighten it only if it exists.
	update storage.buckets
	set allowed_mime_types = array['image/webp'], file_size_limit = 2097152
	where id = 'content';
end;
$migration$;

-- ---------------------------------------------------------------------------
-- 7. A legacy Steam link is applied once. Before, every Discord sign-in re-applied it, so a
--    link an admin had removed came back.
-- ---------------------------------------------------------------------------
alter table public.legacy_steam_links add column if not exists consumed_at timestamptz;

-- Links already applied count as used.
update public.legacy_steam_links l
set consumed_at = coalesce(a.steam_linked_at, now())
from public.accounts a
where a.discord_id = l.discord_id and a.steam_guid = l.steam_guid and l.consumed_at is null;

create or replace function public.handle_discord_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	legacy_guid text;
begin
	if new.provider <> 'discord' then
		return new;
	end if;

	insert into public.accounts (user_id, discord_id, discord_name, discord_avatar_url)
	values (
		new.user_id,
		new.provider_id,
		coalesce(new.identity_data -> 'custom_claims' ->> 'global_name', new.identity_data ->> 'full_name', new.identity_data ->> 'name'),
		new.identity_data ->> 'avatar_url'
	)
	on conflict (user_id) do update set
		discord_name = excluded.discord_name,
		discord_avatar_url = excluded.discord_avatar_url;

	select l.steam_guid into legacy_guid
	from public.legacy_steam_links l
	where l.discord_id = new.provider_id
		and l.consumed_at is null
		and not exists (select 1 from public.accounts a where a.steam_guid = l.steam_guid);

	if legacy_guid is not null then
		update public.accounts
		set steam_guid = legacy_guid, steam_linked_at = now(), steam_link_source = 'legacy'
		where user_id = new.user_id and steam_guid is null;
		if found then
			update public.legacy_steam_links set consumed_at = now() where discord_id = new.provider_id;
		end if;
	end if;

	return new;
end;
$$;

revoke execute on function public.handle_discord_identity() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Links shown on the site are http(s) only (scraped replay links, hand-entered
--    championship links). Bad values already stored are cleared first.
-- ---------------------------------------------------------------------------
update public.events set replay_url = null where replay_url !~* '^https?://';
update public.championships set sign_up_url = null where sign_up_url !~* '^https?://';
update public.championships set info_url = null where info_url !~* '^https?://';
update public.content_cars set download_url = null where download_url !~* '^https?://';
update public.content_tracks set download_url = null where download_url !~* '^https?://';

alter table public.events
	add constraint events_replay_url_http check (replay_url ~* '^https?://');
alter table public.championships
	add constraint championships_sign_up_url_http check (sign_up_url ~* '^https?://'),
	add constraint championships_info_url_http check (info_url ~* '^https?://');
alter table public.content_cars
	add constraint content_cars_download_url_http check (download_url ~* '^https?://');
alter table public.content_tracks
	add constraint content_tracks_download_url_http check (download_url ~* '^https?://');
