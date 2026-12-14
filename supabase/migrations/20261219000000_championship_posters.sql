-- Championship posters: almost every championship or special event has one, always upright.
-- Mods upload them on /admin/championships; they are shown on the championship's page.
-- championships.image_url was never filled in, so it becomes the poster's URL.

alter table public.championships rename column image_url to poster_url;
alter table public.championships
	add constraint championships_poster_url_check check (poster_url is null or poster_url ~ '^https://');

-- Public bucket for the pictures. Uploads go through the admin page (service role) only.
do $migration$
begin
	if exists (select 1 from pg_namespace where nspname = 'storage') then
		insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
		values ('posters', 'posters', true, array['image/webp', 'image/jpeg', 'image/png'], 5242880)
		on conflict (id) do nothing;
	end if;
end;
$migration$;
