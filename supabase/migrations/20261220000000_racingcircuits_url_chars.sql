-- racingcircuits.info has pages with accents and commas in their paths
-- (europe/france/l%C3%A9denon.html, north-america/canada/circuit-gilles-villeneuve%2C-montreal.html).
-- Allow percent-encoded characters and commas; the link still can't leave the site.
alter table public.circuits drop constraint circuits_racingcircuits_url_check;
alter table public.circuits
	add constraint circuits_racingcircuits_url_check check (
		racingcircuits_url ~ '^https://www\.racingcircuits\.info/[A-Za-z0-9/_.,%-]+$'
	);
