import { fail } from '@sveltejs/kit';
import { readManifest, signFiles } from '#lib/server/wrapped.ts';
import { adminClient } from '#lib/server/auth.ts';
import {
	cardLabel,
	downloadName,
	SHARE_FILE,
	storyCards,
	WRAPPED_YEAR,
	type WrappedFile
} from '#lib/wrapped.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	// One visitor's own cards, with short-lived links: never cached.
	setHeaders({ 'cache-control': 'private, no-store' });
	const year = WRAPPED_YEAR;

	const session = await locals.session();
	if (!session) return { year, state: 'signed-out' as const };
	const guid = session.account?.steam_guid;
	if (!guid) return { year, state: 'no-steam' as const };

	// The visitor's own client: the storage policy only lets them read their own folder.
	const [manifest, settings] = await Promise.all([
		readManifest(locals.supabase, year, guid),
		locals.supabase
			.from('driver_settings')
			.select('wrapped_shared')
			.eq('steam_guid', guid)
			.maybeSingle()
	]);
	const shared = settings.data?.wrapped_shared ?? false;
	if (!manifest) return { year, state: 'none' as const, guid, shared };

	const urls = await signFiles(locals.supabase, manifest);
	const withUrls = (f: WrappedFile) => {
		const src = urls.get(f.name);
		return src
			? {
					...f,
					label: cardLabel(f.name),
					src,
					download: `${src}&download=${encodeURIComponent(downloadName(year, f.name))}`
				}
			: null;
	};
	const cards = storyCards(manifest)
		.map(withUrls)
		.filter((c) => c !== null);
	const shareFile = manifest.files.find((f) => f.name === SHARE_FILE);
	if (!cards.length) return { year, state: 'none' as const, guid, shared };

	// Who has seen their Wrapped (admin overview). A failure here must not break the page.
	await adminClient()
		?.rpc('record_wrapped_view', { p_guid: guid, p_year: year, p_cards: cards.length })
		.then(({ error: err }) => err && console.error('record_wrapped_view:', err.message));

	return {
		year,
		state: 'ready' as const,
		guid,
		shared,
		cards,
		share: shareFile ? withUrls(shareFile) : null
	};
};

export const actions: Actions = {
	/** Turns sharing on or off; the visitor's client can only change their own row. */
	share: async ({ request, locals }) => {
		const session = await locals.session();
		const guid = session?.account?.steam_guid;
		if (!guid) return fail(401, { error: 'Sign in and link Steam first.' });
		const shared = (await request.formData()).get('shared') === 'on';

		// Update first: an upsert would also write steam_guid, which drivers may not update.
		const updated = await locals.supabase
			.from('driver_settings')
			.update({ wrapped_shared: shared })
			.eq('steam_guid', guid)
			.select('steam_guid');
		let failed = !!updated.error;
		if (!failed && !updated.data?.length) {
			const inserted = await locals.supabase
				.from('driver_settings')
				.insert({ steam_guid: guid, wrapped_shared: shared });
			failed = !!inserted.error;
		}
		if (failed) return fail(500, { error: "Saving didn't work. Please try again." });
		return { saved: shared };
	}
};
