import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { adminClient, displayName } from '#lib/server/auth.ts';
import { supabase } from '#lib/server/supabase.ts';
import { ICON_TYPES } from '#lib/admin-achievements.ts';
import { POSTER_TYPES } from '#lib/posters.ts';
import { TROPHY_CONTENT_TYPE } from '#lib/trophies.ts';

// Helpers for the admin pages. hooks.server.ts checks the Mod role for every /admin request;
// the service-role client is handed out only when that check passed for this very request,
// so a routing slip can't turn into writes as the service role.

/** Throws 404 unless the current request passed the mod check in hooks.server.ts. */
export function requireMod(locals: Pick<App.Locals, 'mod'> = getRequestEvent().locals): void {
	if (locals.mod !== true) error(404, 'Not found');
}

/** The service-role client for a mod's request, or null when the key isn't set. */
export function modClient() {
	requireMod();
	return adminClient();
}

/**
 * The client the admin pages read with: the service role, which also sees hidden
 * achievements and who changed what (both kept from the public API); without the key, the
 * public client, so the pages still open.
 */
export function reader() {
	return modClient() ?? supabase;
}

/** The service-role client the admin pages write with. */
export function writer() {
	const db = modClient();
	if (!db) error(503, 'SUPABASE_SERVICE_ROLE_KEY is not set, so the admin pages cannot save.');
	return db;
}

/** The mod's name, kept with what they changed. */
export async function modName(locals: App.Locals): Promise<string | null> {
	const session = await locals.session();
	return session ? displayName(session.user, session.account) : null;
}

/**
 * Uploads an achievement icon (already checked with iconProblem) and returns its public URL.
 * The ?v= part makes browsers and the CDN load the new picture after a change.
 */
export async function uploadIcon(key: string, file: File): Promise<string> {
	const db = writer();
	const ext = ICON_TYPES[file.type as keyof typeof ICON_TYPES];
	const path = `${key}.${ext}`;
	const { error: err } = await db.storage
		.from('achievements')
		.upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: true });
	if (err) throw new Error(`Uploading the icon failed: ${err.message}`);
	const { data } = db.storage.from('achievements').getPublicUrl(path);
	return `${data.publicUrl}?v=${Date.now().toString(36)}`;
}

/**
 * Uploads a championship poster (already checked with posterProblem) and returns its public
 * URL. Other formats of the same poster are removed, so one championship keeps one file.
 */
export async function uploadPoster(championshipId: number, file: File): Promise<string> {
	const db = writer();
	const ext = POSTER_TYPES[file.type as keyof typeof POSTER_TYPES];
	const path = `${championshipId}.${ext}`;
	const { error: err } = await db.storage
		.from('posters')
		.upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: true });
	if (err) throw new Error(`Uploading the poster failed: ${err.message}`);
	await removePoster(championshipId, path);
	const { data } = db.storage.from('posters').getPublicUrl(path);
	return `${data.publicUrl}?v=${Date.now().toString(36)}`;
}

/** Deletes a championship's poster files, except `keep` (failures here don't matter). */
export async function removePoster(championshipId: number, keep?: string): Promise<void> {
	const paths = Object.values(POSTER_TYPES)
		.map((ext) => `${championshipId}.${ext}`)
		.filter((p) => p !== keep);
	await writer()
		.storage.from('posters')
		.remove(paths)
		.catch(() => undefined);
}

/**
 * Uploads a championship trophy model (already checked) and returns its public URL.
 * The ?v= part makes browsers and the CDN load the new model after a change.
 */
export async function uploadTrophy(
	championshipId: number,
	position: number,
	bytes: ArrayBuffer
): Promise<string> {
	const db = writer();
	const path = `${championshipId}/p${position}.glb`;
	const { error: err } = await db.storage
		.from('trophies')
		.upload(path, bytes, { contentType: TROPHY_CONTENT_TYPE, upsert: true });
	if (err) throw new Error(`Uploading the trophy failed: ${err.message}`);
	const { data } = db.storage.from('trophies').getPublicUrl(path);
	return `${data.publicUrl}?v=${Date.now().toString(36)}`;
}

/** Deletes a trophy's model file (failures here don't matter). */
export async function removeTrophy(championshipId: number, position: number): Promise<void> {
	await writer()
		.storage.from('trophies')
		.remove([`${championshipId}/p${position}.glb`])
		.catch(() => undefined);
}
