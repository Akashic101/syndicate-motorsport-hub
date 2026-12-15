<script lang="ts">
	import logo from '#lib/assets/syndicate-logo.svg';
	import { site } from '#lib/site.ts';
</script>

<footer class="border-t">
	<div
		class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 text-sm text-muted-foreground sm:px-8"
	>
		<p class="flex items-center gap-3">
			<img src={logo} alt="" class="size-8" width="32" height="32" />
			{site.name}
		</p>
		<ul class="flex flex-wrap gap-x-6 gap-y-2">
			{#each site.socials as s (s.href)}
				<li>
					<a
						data-umami-event="social-link"
						data-umami-event-network={s.label}
						data-umami-event-place="footer"
						href={s.href}
						rel="external noopener"
						class="inline-flex min-h-8 items-center hover:text-foreground"
					>
						{s.label}
					</a>
				</li>
			{/each}
			<li>
				<a
					href={site.rulebook}
					rel="external noopener"
					class="inline-flex min-h-8 items-center hover:text-foreground"
					data-umami-event="rulebook"
					data-umami-event-place="footer"
				>
					Rulebook
				</a>
			</li>
		</ul>
	</div>
</footer>
