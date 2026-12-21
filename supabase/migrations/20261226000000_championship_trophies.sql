-- Championship trophies: 3D models (GLB) for P1, P2 and P3 of a championship.
-- Mods upload them on /admin/championships. Once the championship is finished, the drivers
-- placed 1st to 3rd in its standings (in every class) hold that trophy: it shows on their
-- profile and on the championship's page. A driver picks up to 5 to show first.

create table public.championship_trophies (
	id bigint generated always as identity primary key,
	championship_id bigint not null references public.championships (id) on delete cascade,
	position smallint not null check (position between 1 and 3),
	model_url text not null check (model_url ~ '^https://'),
	updated_at timestamptz not null default now(),
	unique (championship_id, position)
);

create trigger championship_trophies_updated_at before update on public.championship_trophies
	for each row execute function public.set_updated_at();

-- Who holds which trophy: finished championships only, from the synced standings.
create view public.driver_trophies with (security_invoker = true) as
select
	t.id as trophy_id,
	t.championship_id,
	t.position,
	t.model_url,
	s.class_id,
	s.driver_guid,
	s.driver_name
from public.championship_trophies t
join public.championships c on c.id = t.championship_id and c.status = 'finished'
join public.championship_standings s on s.championship_id = t.championship_id and s.standing = t.position;

-- Up to 5 trophy ids, in display order. Only trophies the driver holds.
alter table public.driver_settings
	add column pinned_trophies bigint[] not null default '{}'
		check (cardinality(pinned_trophies) <= 5 and array_position(pinned_trophies, null) is null);

create function public.check_pinned_trophies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	missing bigint;
begin
	select p into missing
	from unnest(new.pinned_trophies) p
	where not exists (
		select 1 from public.driver_trophies dt
		where dt.driver_guid = new.steam_guid and dt.trophy_id = p
	)
	limit 1;
	if missing is not null then
		raise exception 'trophy % is not yours', missing using errcode = 'check_violation';
	end if;
	if (select count(distinct p) from unnest(new.pinned_trophies) p) <> cardinality(new.pinned_trophies) then
		raise exception 'a trophy can only be picked once' using errcode = 'check_violation';
	end if;
	return new;
end;
$$;

create trigger driver_settings_pinned_trophies before insert or update of pinned_trophies on public.driver_settings
	for each row execute function public.check_pinned_trophies();

-- ---------------------------------------------------------------------------
-- Access: public read; trophies are written by the admin page (service role) only;
-- a driver picks their own pinned trophies.
-- ---------------------------------------------------------------------------
alter table public.championship_trophies enable row level security;
create policy "public read" on public.championship_trophies for select to anon, authenticated using (true);

revoke insert, update, delete, truncate on public.championship_trophies from anon, authenticated;
grant select on public.championship_trophies, public.driver_trophies to anon, authenticated;

grant insert (pinned_trophies) on public.driver_settings to authenticated;
grant update (pinned_trophies) on public.driver_settings to authenticated;

revoke execute on function public.check_pinned_trophies() from public, anon, authenticated;

-- Public bucket for the models. Uploads go through the admin page (service role) only.
do $migration$
begin
	if exists (select 1 from pg_namespace where nspname = 'storage') then
		insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
		values ('trophies', 'trophies', true, array['model/gltf-binary'], 20971520)
		on conflict (id) do nothing;
	end if;
end;
$migration$;
