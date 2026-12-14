import { describe, expect, it } from 'vitest';
import { parseSocial, profileLinks, socialUrl } from './socials.ts';

describe('parseSocial', () => {
	it('treats an empty field as removing the link', () => {
		expect(parseSocial('youtube', '  ')).toBe('');
	});

	it('reads YouTube handles, URLs and channel ids', () => {
		expect(parseSocial('youtube', '@SimRacer')).toBe('@SimRacer');
		expect(parseSocial('youtube', 'SimRacer')).toBe('@SimRacer');
		expect(parseSocial('youtube', 'https://www.youtube.com/@SimRacer/videos')).toBe('@SimRacer');
		expect(parseSocial('youtube', 'youtube.com/@SimRacer')).toBe('@SimRacer');
		expect(parseSocial('youtube', 'https://m.youtube.com/channel/UCabcdefghijklmnopqrstuv')).toBe(
			'UCabcdefghijklmnopqrstuv'
		);
	});

	it('reads Twitch names and URLs, lower-cased', () => {
		expect(parseSocial('twitch', 'SimRacer_99')).toBe('simracer_99');
		expect(parseSocial('twitch', 'https://www.twitch.tv/SimRacer_99')).toBe('simracer_99');
		expect(parseSocial('twitch', 'twitch.tv/simracer/videos')).toBe('simracer');
	});

	it('reads Bluesky handles and profile URLs', () => {
		expect(parseSocial('bluesky', '@Racer.bsky.social')).toBe('racer.bsky.social');
		expect(parseSocial('bluesky', 'https://bsky.app/profile/racer.bsky.social')).toBe(
			'racer.bsky.social'
		);
		expect(parseSocial('bluesky', 'racer.example.com')).toBe('racer.example.com');
	});

	it('refuses other sites and broken handles', () => {
		expect(parseSocial('youtube', 'https://evil.example/@SimRacer')).toBeNull();
		expect(parseSocial('youtube', 'javascript:alert(1)')).toBeNull();
		expect(parseSocial('twitch', 'abc')).toBeNull();
		expect(parseSocial('twitch', 'https://twitch.tv.evil.example/racer')).toBeNull();
		expect(parseSocial('bluesky', 'racer')).toBeNull();
		expect(parseSocial('bluesky', 'https://bsky.app/')).toBeNull();
	});
});

describe('socialUrl', () => {
	it('builds profile links', () => {
		expect(socialUrl('youtube', '@SimRacer')).toBe('https://www.youtube.com/@SimRacer');
		expect(socialUrl('youtube', 'UCabcdefghijklmnopqrstuv')).toBe(
			'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv'
		);
		expect(socialUrl('twitch', 'racer')).toBe('https://www.twitch.tv/racer');
		expect(socialUrl('bluesky', 'racer.bsky.social')).toBe(
			'https://bsky.app/profile/racer.bsky.social'
		);
	});
});

describe('profileLinks', () => {
	it('lists only what the driver filled in, Steam only when shown', () => {
		const guid = '76561198000000000';
		expect(profileLinks(null, guid)).toEqual([]);
		expect(
			profileLinks({ youtube: null, twitch: 'racer', bluesky: null, show_steam: true }, guid).map(
				(l) => l.label
			)
		).toEqual(['Twitch', 'Steam']);
		expect(profileLinks({ twitch: 'racer', show_steam: false }, guid)).toHaveLength(1);
	});
});
