/** Community-wide links and names, used in the header, footer and calls to action. */
export const site = {
	name: 'Syndicate Motorsport',
	discordInvite: 'https://discord.gg/c3N6ZkAEue',
	socials: [
		{ label: 'Discord', href: 'https://discord.gg/c3N6ZkAEue' },
		{ label: 'YouTube', href: 'https://www.youtube.com/@syndicatemotorsport' },
		{ label: 'Instagram', href: 'https://www.instagram.com/syndicate.motorsport/' },
		{ label: 'Bluesky', href: 'https://bsky.app/profile/synmotorsport.bsky.social' },
		{ label: 'Patreon', href: 'https://www.patreon.com/syndicate_motorsport' }
	],
	patreon: 'https://www.patreon.com/syndicate_motorsport',
	/** The community rulebook (Google Doc): racing rules for open nights and championships. */
	rulebook: 'https://docs.google.com/document/d/1INAGo4rZKlLax-fJ1BGadewKlU48TvNMUSk5d5u6OZo',
	/** Patreon tiers (prices plus VAT). Keep in sync with Patreon. */
	tiers: [
		{
			id: 'supporter',
			name: 'Supporter',
			price: '€2',
			recommended: true,
			perks: [
				'Supporter role on Discord',
				'Early league registration',
				'Priority slots on full grids',
				'Supporter channels'
			]
		},
		{
			id: 'plus',
			name: 'Supporter Plus',
			price: '€6.50',
			recommended: false,
			perks: [
				'Everything in Supporter',
				'Custom car and driver livery for leagues',
				'One digital artwork commission a month'
			]
		},
		{
			id: 'pro',
			name: 'Supporter Pro',
			price: '€13',
			recommended: false,
			perks: [
				'Everything in Supporter Plus',
				'Your own AC dedicated server',
				'A say in planning discussions'
			]
		}
	],
	/** First race in the results database. */
	since: 'November 2022'
} as const;
