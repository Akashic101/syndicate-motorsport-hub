-- Who has seen their Wrapped: written by the site's server (service role) when a member opens
-- their own Wrapped on /wrapped, and as they click through the cards. Not readable by anyone
-- else; the admin page reads it with the service role.

create table public.wrapped_views (
	steam_guid text not null,
	year int not null,
	first_seen_at timestamptz not null default now(),
	last_seen_at timestamptz not null default now(),
	views int not null default 1 check (views > 0),
	-- the furthest card reached (1-based) out of how many
	cards_seen int not null default 1 check (cards_seen >= 0),
	cards_total int check (cards_total >= 0),
	finished_at timestamptz,
	primary key (steam_guid, year)
);

alter table public.wrapped_views enable row level security;
revoke all on public.wrapped_views from anon, authenticated;

/** One more visit; the first creates the row. */
create function public.record_wrapped_view(p_guid text, p_year int, p_cards int)
returns void
language sql
security definer
set search_path = ''
as $$
	insert into public.wrapped_views (steam_guid, year, cards_total)
	values (p_guid, p_year, p_cards)
	on conflict (steam_guid, year) do update
		set views = public.wrapped_views.views + 1,
			last_seen_at = now(),
			cards_total = excluded.cards_total;
$$;

/** The member reached card p_card (1-based); the last card marks the Wrapped as finished. */
create function public.record_wrapped_progress(p_guid text, p_year int, p_card int)
returns void
language sql
security definer
set search_path = ''
as $$
	update public.wrapped_views
	set cards_seen = greatest(cards_seen, least(p_card, coalesce(cards_total, p_card))),
		last_seen_at = now(),
		finished_at = coalesce(finished_at,
			case when cards_total is not null and p_card >= cards_total then now() end)
	where steam_guid = p_guid and year = p_year;
$$;

revoke all on function public.record_wrapped_view(text, int, int) from public, anon, authenticated;
revoke all on function public.record_wrapped_progress(text, int, int) from public, anon, authenticated;
grant execute on function public.record_wrapped_view(text, int, int) to service_role;
grant execute on function public.record_wrapped_progress(text, int, int) to service_role;
