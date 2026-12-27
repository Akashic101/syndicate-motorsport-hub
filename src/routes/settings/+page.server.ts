import { fail } from '@sveltejs/kit';
import { adminClient, displayName } from '#lib/server/auth.ts';
import { cleanHardware, HARDWARE, hardwareErrors } from '#lib/hardware.ts';
import { BIO_MAX, parseSocial, SOCIALS } from '#lib/socials.ts';
import { driverTrophies } from '#lib/server/trophies.ts';
import { cleanPins, type Trophy } from '#lib/trophies.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	// About one visitor: never cached.
	setHeaders({ 'cache-control': 'private, no-store' });

	const session = await locals.session();
	if (!session) return { signedIn: false as const };

	const { user, account } = session;
	let driverName: string | null = null;
	let profile = null;
	let trophies: Trophy[] = [];
	let pinnedTrophies: number[] = [];
	if (account?.steam_guid) {
		const [driver, settings, held] = await Promise.all([
			locals.supabase.from('drivers').select('name').eq('guid', account.steam_guid).maybeSingle(),
			locals.supabase
				// The driver's own details, also when their profile is hidden.
				.from('driver_profiles')
				.select('bio, youtube, twitch, bluesky, show_steam, hardware, pinned_trophies')
				.eq('steam_guid', account.steam_guid)
				.maybeSingle(),
			driverTrophies(locals.supabase, account.steam_guid)
		]);
		// One entry per trophy, even when it was won in two classes.
		trophies = [...new Map(held.map((t) => [t.id, t])).values()];
		pinnedTrophies = settings.data?.pinned_trophies ?? [];
		driverName = driver.data?.name ?? null;
		profile = {
			bio: settings.data?.bio ?? '',
			youtube: settings.data?.youtube ?? '',
			twitch: settings.data?.twitch ?? '',
			bluesky: settings.data?.bluesky ?? '',
			showSteam: settings.data?.show_steam ?? false,
			hardware: cleanHardware(settings.data?.hardware as Record<string, unknown> | null)
		};
	}

	return {
		signedIn: true as const,
		name: displayName(user, account),
		avatarUrl: account?.discord_avatar_url ?? null,
		hasAccount: !!account,
		steam: account?.steam_guid
			? {
					guid: account.steam_guid,
					driverName,
					source: account.steam_link_source,
					linkedAt: account.steam_linked_at
				}
			: null,
		canLinkSteam: !!adminClient(),
		profile,
		trophies,
		pinnedTrophies
	};
};

export const actions: Actions = {
	/** The "about me" and channel links on the driver's public profile. */
	profile: async ({ request, locals }) => {
		const session = await locals.session();
		const guid = session?.account?.steam_guid;
		if (!guid) return fail(401, { error: 'Sign in and link Steam first.' });

		const form = await request.formData();
		const text = (name: string) => {
			const v = form.get(name);
			return typeof v === 'string' ? v : '';
		};
		const values = {
			bio: text('bio').trim(),
			youtube: text('youtube'),
			twitch: text('twitch'),
			bluesky: text('bluesky'),
			showSteam: form.get('show_steam') === 'on',
			// Fields are named hw_<key> (hw_wheelbase, hw_gpu, …).
			hardware: cleanHardware(Object.fromEntries(HARDWARE.map((f) => [f.key, text(`hw_${f.key}`)])))
		};

		const errors: Record<string, string> = {};
		if (values.bio.length > BIO_MAX) errors.bio = `Keep it to ${BIO_MAX} characters.`;
		const handles: Record<string, string | null> = {};
		for (const s of SOCIALS) {
			const handle = parseSocial(s.key, values[s.key]);
			if (handle === null) errors[s.key] = `That doesn't look like a ${s.label} handle or link.`;
			else handles[s.key] = handle || null;
		}
		for (const [key, message] of Object.entries(hardwareErrors(values.hardware)))
			errors[`hw_${key}`] = message;
		if (Object.keys(errors).length) return fail(400, { values, errors });

		const row = {
			bio: values.bio || null,
			youtube: handles.youtube,
			twitch: handles.twitch,
			bluesky: handles.bluesky,
			show_steam: values.showSteam,
			hardware: Object.keys(values.hardware).length ? values.hardware : null
		};
		// Update first: an upsert would also write steam_guid, which drivers may not update.
		const updated = await locals.supabase
			.from('driver_settings')
			.update(row)
			.eq('steam_guid', guid)
			.select('steam_guid');
		let failed = !!updated.error;
		if (!failed && !updated.data?.length) {
			const inserted = await locals.supabase
				.from('driver_settings')
				.insert({ steam_guid: guid, ...row });
			failed = !!inserted.error;
		}
		if (failed) return fail(500, { values, error: "Saving didn't work. Please try again." });
		return { saved: true };
	},

	/** The trophies shown first on the driver's profile (up to five, in this order). */
	trophies: async ({ request, locals }) => {
		const session = await locals.session();
		const guid = session?.account?.steam_guid;
		if (!guid) return fail(401, { trophiesError: 'Sign in and link Steam first.' });

		const form = await request.formData();
		const ticked = new Set(form.getAll('trophy').map(String));
		const ordered = [...form.getAll('order').map(String), ...ticked].filter((id) => ticked.has(id));
		const held = await driverTrophies(locals.supabase, guid);
		const pinned_trophies = cleanPins(
			ordered,
			held.map((t) => t.id)
		);

		const updated = await locals.supabase
			.from('driver_settings')
			.update({ pinned_trophies })
			.eq('steam_guid', guid)
			.select('steam_guid');
		let failed = !!updated.error;
		if (!failed && !updated.data?.length) {
			const inserted = await locals.supabase
				.from('driver_settings')
				.insert({ steam_guid: guid, pinned_trophies });
			failed = !!inserted.error;
		}
		if (failed) return fail(500, { trophiesError: "Saving didn't work. Please try again." });
		return { trophiesSaved: true };
	}
};
