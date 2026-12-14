-- Public profile: a short "about me" and links to the driver's channels, shown on their
-- driver page and edited on /settings.
--
-- Channels are stored as handles, never as URLs: the site builds the links itself, so a
-- driver can't put an arbitrary (or javascript:) link on their page. The website parses
-- pasted URLs into these forms (src/lib/socials.ts); the checks here are the backstop.
-- Steam needs no handle: the linked Steam account is already known, the driver only
-- chooses whether to show it.

alter table public.driver_settings
	add column bio text check (bio is null or length(btrim(bio)) between 1 and 500),
	-- '@handle' or a channel id ('UC' + 22 characters)
	add column youtube text check (
		youtube is null or youtube ~ '^(@[A-Za-z0-9._-]{3,30}|UC[A-Za-z0-9_-]{22})$'
	),
	add column twitch text check (twitch is null or twitch ~ '^[a-z0-9_]{4,25}$'),
	-- a domain handle such as 'name.bsky.social' (lower case, no '@')
	add column bluesky text check (
		bluesky is null
		or (length(bluesky) <= 253 and bluesky ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$')
	),
	add column show_steam boolean not null default false;

grant insert (bio, youtube, twitch, bluesky, show_steam) on public.driver_settings to authenticated;
grant update (bio, youtube, twitch, bluesky, show_steam) on public.driver_settings to authenticated;
