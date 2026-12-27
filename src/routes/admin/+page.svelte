<script lang="ts">
	import FlagIcon from '@lucide/svelte/icons/flag';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import PuzzleIcon from '@lucide/svelte/icons/puzzle';
	import GiftIcon from '@lucide/svelte/icons/gift';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import {
		adminAchievementsHref,
		adminChampionshipsHref,
		adminCircuitsHref,
		adminTrackGameHref,
		adminWrappedHref
	} from '#lib/links.ts';
</script>

<svelte:head>
	<title>Admin · Syndicate Motorsport</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader title="Admin" description="For members with the Mod role on our Discord server." />

<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
	<li>
		<a
			href={adminAchievementsHref()}
			class="flex h-full gap-4 rounded-lg border bg-card p-5 hover:border-primary"
		>
			<TrophyIcon class="size-6 shrink-0 text-primary" />
			<span>
				<span class="block font-bold">Achievements</span>
				<span class="text-sm text-muted-foreground">
					Create, edit, hide and delete achievements; award or take them away; approve missing ones.
				</span>
			</span>
		</a>
	</li>
	<li>
		<a
			href={adminCircuitsHref()}
			class="flex h-full gap-4 rounded-lg border bg-card p-5 hover:border-primary"
		>
			<MapPinIcon class="size-6 shrink-0 text-primary" />
			<span>
				<span class="block font-bold">Circuits</span>
				<span class="text-sm text-muted-foreground">
					Which real circuit each track is based on; links to Wikipedia and racingcircuits.info.
				</span>
			</span>
		</a>
	</li>
	<li>
		<a
			href={adminChampionshipsHref()}
			class="flex h-full gap-4 rounded-lg border bg-card p-5 hover:border-primary"
		>
			<FlagIcon class="size-6 shrink-0 text-primary" />
			<span>
				<span class="block font-bold">Championships</span>
				<span class="text-sm text-muted-foreground">
					Upload the poster of a championship or special event.
				</span>
			</span>
		</a>
	</li>
	<li>
		<a
			href={adminWrappedHref()}
			class="flex h-full gap-4 rounded-lg border bg-card p-5 hover:border-primary"
		>
			<GiftIcon class="size-6 shrink-0 text-primary" />
			<span>
				<span class="block font-bold">Wrapped views</span>
				<span class="text-sm text-muted-foreground">
					Who has seen their Wrapped, how far they clicked, and who hasn't opened it yet.
				</span>
			</span>
		</a>
	</li>
	<li>
		<a
			href={adminTrackGameHref()}
			class="flex h-full gap-4 rounded-lg border bg-card p-5 hover:border-primary"
		>
			<PuzzleIcon class="size-6 shrink-0 text-primary" />
			<span>
				<span class="block font-bold">Track of the Day</span>
				<span class="text-sm text-muted-foreground">
					Change today's track; reset the round, the leaderboard or the whole game.
				</span>
			</span>
		</a>
	</li>
</ul>
