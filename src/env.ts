import { defineEnvVars } from '@sveltejs/kit/env';

function url(value: string | undefined) {
	if (!value) throw new Error('is required (Supabase project URL, e.g. https://xyz.supabase.co)');
	return new URL(value).toString().replace(/\/$/, '');
}

export const variables = defineEnvVars({
	SUPABASE_URL: {
		description: 'Supabase project URL (Project Settings -> Data API)',
		schema: url
	},
	SUPABASE_ANON_KEY: {
		description:
			'Supabase publishable / anon key. Read-only thanks to row level security; never use the service-role key here.'
	},
	SUPABASE_SERVICE_ROLE_KEY: {
		description:
			'Supabase secret / service-role key. Server only. Used to save a Steam link after Steam confirmed it, for the admin pages and for Track of the Day. Without it, those are switched off.',
		schema: (value) => value?.trim() || undefined
	},
	DISCORD_BOT_TOKEN: {
		description:
			"Token of a bot that is a member of the Discord server. Server only. Used to read members' roles for the admin pages; without it nobody can open them.",
		schema: (value) => value?.trim() || undefined
	},
	DISCORD_GUILD_ID: {
		description: 'The Discord server id.',
		schema: (value) => value?.trim() || '766219928109580318'
	},
	ADMIN_ROLE_IDS: {
		description:
			'Discord role ids (comma separated) whose members can open the admin pages. Default: the "Mod" role.',
		schema: (value) =>
			(value?.trim() || '830821073171251230')
				.split(',')
				.map((id) => id.trim())
				.filter(Boolean)
	}
});
