import { redirect } from '@sveltejs/kit';
import { settingsHref } from '#lib/links.ts';
import { safeNext } from '#lib/server/steam.ts';
import type { RequestHandler } from './$types';

/** Discord (through Supabase Auth) sends the visitor back here with a one-time code. */
export const GET: RequestHandler = async ({ url, locals }) => {
	const code = url.searchParams.get('code');
	if (!code) redirect(303, settingsHref({ error: url.searchParams.get('error') ?? 'discord' }));

	const { error } = await locals.supabase.auth.exchangeCodeForSession(code);
	if (error) redirect(303, settingsHref({ error: 'discord' }));
	redirect(303, safeNext(url.searchParams.get('next')));
};
