-- A driver's hardware (sim rig and PC), edited on /settings and shown on their driver page.
-- One JSON object of short text fields (src/lib/hardware.ts lists and checks them); the
-- check here is the backstop: an object, and small.
alter table public.driver_settings
	add column hardware jsonb check (
		hardware is null or (jsonb_typeof(hardware) = 'object' and length(hardware::text) <= 2000)
	);

grant insert (hardware) on public.driver_settings to authenticated;
grant update (hardware) on public.driver_settings to authenticated;
