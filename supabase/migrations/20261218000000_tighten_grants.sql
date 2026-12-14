-- Tidy client grants. Neither change alters what the site can do.

-- circuits is written only by the sync script and the admin page (service role); clients
-- only read it. Supabase's default grants also left REFERENCES and TRIGGER behind.
revoke all on public.circuits from anon, authenticated;
grant select on public.circuits to anon, authenticated;

-- lap_record_holders is a read-only view (window functions, joins), so these write grants
-- could never be used; drop them so they stop showing up in audits.
revoke all on public.lap_record_holders from anon, authenticated;
grant select on public.lap_record_holders to anon, authenticated;
