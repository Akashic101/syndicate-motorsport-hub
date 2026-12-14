import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** The account page moved to /settings; old links and bookmarks keep working. */
export const GET: RequestHandler = ({ url }) => {
	redirect(308, `/settings${url.search}`);
};
