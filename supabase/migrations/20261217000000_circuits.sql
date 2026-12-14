-- Real-world facts about the circuit behind a track folder, shown on the track pages.
--
-- One row per track folder (all its layouts share it). The circuit sync
-- (bun run sync:circuits) matches folders to Wikidata items and copies the facts from
-- Wikidata, the English Wikipedia and Wikimedia Commons. Mods correct matches and add the
-- racingcircuits.info page on /admin/circuits.
--
-- match_source = 'auto': found by the sync, which may re-match it.
-- match_source = 'manual': set by a mod; the sync only refreshes the facts. A manual row
-- without a wikidata_id means "this track has no real circuit": the sync leaves it alone.

create table public.circuits (
	track_name text primary key,
	wikidata_id text check (wikidata_id ~ '^Q[1-9][0-9]*$'),
	match_source text not null default 'auto' check (match_source in ('auto', 'manual')),
	-- Only ever a page on racingcircuits.info; the website builds nothing else from it.
	racingcircuits_url text check (
		racingcircuits_url ~ '^https://www\.racingcircuits\.info/[A-Za-z0-9/_.-]+$'
	),

	-- Copied from Wikidata (CC0), Wikipedia (CC BY-SA 4.0) and Commons (licence per picture).
	label text,
	wikipedia_url text check (wikipedia_url ~ '^https://en\.wikipedia\.org/wiki/'),
	summary text,
	opened smallint check (opened between 1800 and 2100),
	latitude double precision check (latitude between -90 and 90),
	longitude double precision check (longitude between -180 and 180),
	location text,
	country text,
	website text check (website ~ '^https?://'),
	image_url text check (image_url ~ '^https://(upload|thumb)\.wikimedia\.org/'),
	image_page_url text check (image_page_url ~ '^https://commons\.wikimedia\.org/'),
	image_credit text,
	image_license text,

	synced_at timestamptz, -- when the facts were last copied (or the match last tried)
	updated_by text, -- the mod who last changed the match or the racingcircuits.info page
	updated_at timestamptz not null default now(),
	check (wikidata_id is not null or label is null)
);

create trigger circuits_updated_at before update on public.circuits
	for each row execute function public.set_updated_at();

alter table public.circuits enable row level security;
create policy "public read" on public.circuits for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.circuits from anon, authenticated;
grant select on public.circuits to anon, authenticated;
