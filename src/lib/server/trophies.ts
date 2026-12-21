import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/database.types.ts';
import { must } from '#lib/server/queries.ts';
import { byNewest, type Trophy } from '#lib/trophies.ts';

/** Every trophy a driver holds (finished championships, P1 to P3), newest first. */
export async function driverTrophies(
	db: SupabaseClient<Database>,
	guid: string
): Promise<Trophy[]> {
	const held = must(
		await db
			.from('driver_trophies')
			.select('trophy_id, championship_id, position, model_url')
			.eq('driver_guid', guid)
	);
	if (!held?.length) return [];
	const champs = must(
		await db
			.from('championships')
			.select('id, slug, name, end_date')
			.in('id', [...new Set(held.map((h) => h.championship_id!))])
	);
	const byId = new Map((champs ?? []).map((c) => [c.id, c]));
	return held
		.flatMap((h) => {
			const c = byId.get(h.championship_id!);
			if (!c || h.trophy_id == null || h.position == null || !h.model_url) return [];
			return [
				{
					id: h.trophy_id,
					position: h.position,
					modelUrl: h.model_url,
					championship: { id: c.id, slug: c.slug, name: c.name, endDate: c.end_date }
				}
			];
		})
		.sort(byNewest);
}
