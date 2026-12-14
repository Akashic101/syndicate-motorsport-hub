// Championship posters (uploaded on /admin/championships, shown on the championship page).

export const POSTER_TYPES = {
	'image/webp': 'webp',
	'image/jpeg': 'jpg',
	'image/png': 'png'
} as const;
export const POSTER_MAX_BYTES = 5 * 1024 * 1024;

/** Why this file can't be a poster, or null when it can. */
export function posterProblem(file: File): string | null {
	if (!(file.type in POSTER_TYPES)) return 'The poster must be a WebP, JPEG or PNG picture.';
	if (file.size > POSTER_MAX_BYTES) return 'The poster must be 5 MB or smaller.';
	return null;
}
