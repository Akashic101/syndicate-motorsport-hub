<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import StarIcon from '@lucide/svelte/icons/star';
	import { getCarNames } from '#lib/cars.ts';
	import { day } from '#lib/format.ts';
	import { settingsHref, carHref, driverHref, myRatingHref } from '#lib/links.ts';
	import {
		COMMENT_MAX,
		CRITERIA,
		summarize,
		type MyRatingState,
		type PublicRating,
		type RatingInput
	} from '#lib/race-ratings.ts';

	/** Drivers' ratings of a race, and the form to rate it for drivers who took part. */
	let { ratings, server, file }: { ratings: PublicRating[]; server: string; file: string } =
		$props();

	const getCars = getCarNames();
	const carNames = $derived(getCars());
	const carName = (model: string | null) => (model && carNames.get(model)) || model || '';

	const summary = $derived(summarize(ratings));
	const reviews = $derived(ratings.filter((r) => r.public));
	const hiddenCount = $derived(ratings.length - reviews.length);

	// Whether the visitor may rate: pages are the same for everyone, so asked from the browser.
	let mine = $state<MyRatingState | null>(null);
	let editing = $state(false);
	let busy = $state(false);
	let errors = $state<Partial<Record<keyof RatingInput, string>>>({});
	let problem = $state<string | null>(null);
	let saved = $state<string | null>(null);

	async function loadMine() {
		mine = await fetch(myRatingHref(server, file), { cache: 'no-store' })
			.then((r) => (r.ok ? (r.json() as Promise<MyRatingState>) : null))
			.catch(() => null);
	}
	onMount(loadMine);

	const rating = $derived(mine?.state === 'can-rate' ? mine.rating : null);
	const showForm = $derived(mine?.state === 'can-rate' && (editing || !mine.rating));
	// Follows the saved comment; typing updates it.
	let commentLength = $derived(rating?.comment?.length ?? 0);

	const submit = () => {
		busy = true;
		problem = null;
		saved = null;
		return async ({
			result,
			update
		}: {
			result: { type: string; data?: Record<string, unknown> };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			if (result.type === 'failure') {
				errors = (result.data?.errors as typeof errors | undefined) ?? {};
				problem = (result.data?.message as string | undefined) ?? null;
			} else if (result.type === 'success') {
				errors = {};
				editing = false;
				saved = result.data?.deleted ? 'Your rating was deleted.' : 'Thanks! Your rating is saved.';
				await update({ reset: false });
				await loadMine();
			} else {
				await update();
			}
			busy = false;
		};
	};

	const next = $derived(page.url.pathname);
	const scoreClass = (n: number) =>
		n >= 8 ? 'text-primary' : n >= 5 ? 'text-foreground' : 'text-destructive';
</script>

<section aria-labelledby="ratings" class="mb-10">
	<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
		<h2 id="ratings" class="text-lg font-semibold tracking-tight">Driver ratings</h2>
		{#if summary}
			<p class="text-sm text-muted-foreground">
				<StarIcon class="inline size-4 align-[-2px] text-primary" />
				<strong class="text-foreground">{summary.overall.toFixed(1)}</strong> / 10 from {summary.count}
				{summary.count === 1 ? 'driver' : 'drivers'}
			</p>
		{/if}
	</div>

	{#if summary}
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
			{#each CRITERIA as c (c.key)}
				{@const avg = summary.averages[c.key]}
				<li class="rounded-lg border bg-card p-4">
					<p class="text-sm text-muted-foreground">{c.label}</p>
					<p class={['mt-1 display text-3xl num', scoreClass(avg)]}>{avg.toFixed(1)}</p>
					<div class="mt-2 h-1.5 rounded-full bg-secondary" aria-hidden="true">
						<div class="h-full rounded-full bg-primary" style:width="{avg * 10}%"></div>
					</div>
				</li>
			{/each}
		</ul>

		{#if summary.cars.length > 1}
			<div class="mt-4 overflow-x-auto rounded-lg border bg-card">
				<table class="w-full text-sm">
					<thead class="text-left text-muted-foreground">
						<tr>
							<th class="px-4 py-2 font-medium">Car</th>
							<th class="px-4 py-2 text-right font-medium">Enjoyment</th>
							<th class="px-4 py-2 text-right font-medium">Quality</th>
							<th class="px-4 py-2 text-right font-medium">Ratings</th>
						</tr>
					</thead>
					<tbody class="divide-y">
						{#each summary.cars as car (car.car_model)}
							<tr>
								<td class="px-4 py-2">
									<a class="link" href={carHref(car.car_model)}>{carName(car.car_model)}</a>
								</td>
								<td class="px-4 py-2 text-right num">{car.car_fun.toFixed(1)}</td>
								<td class="px-4 py-2 text-right num">{car.car_quality.toFixed(1)}</td>
								<td class="px-4 py-2 text-right text-muted-foreground num">{car.count}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	{:else}
		<p class="rounded-lg border bg-card p-4 text-muted-foreground">
			No driver has rated this race yet.
		</p>
	{/if}

	<!-- The visitor's own rating -->
	{#if saved}
		<p role="status" class="mt-4 rounded-lg border border-primary/50 bg-primary/10 p-3 text-sm">
			{saved}
		</p>
	{/if}
	{#if mine?.state === 'signed-out'}
		<form
			method="POST"
			action={resolve('/auth/discord')}
			class="mt-4 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4"
		>
			<input type="hidden" name="next" value={next} />
			<span class="flex-1">Raced in this one? Sign in to rate it.</span>
			<button
				data-umami-event="sign-in"
				data-umami-event-place="race-rating"
				class="inline-flex min-h-10 items-center rounded-md border px-4 font-bold hover:bg-secondary"
			>
				Sign in
			</button>
		</form>
	{:else if mine?.state === 'no-steam'}
		<p class="mt-4 rounded-lg border bg-card p-4">
			Raced in this one? <a class="font-semibold link" href={settingsHref()}>
				Link your Steam account
			</a>
			to rate it.
		</p>
	{:else if mine?.state === 'can-rate' && rating && !editing}
		<div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card p-4">
			<span class="flex-1">
				<strong>Your rating</strong>
				<span class="text-sm text-muted-foreground">
					· {carName(rating.car_model)} · {CRITERIA.map((c) => rating[c.key]).join(' / ')}
					· {rating.public ? 'public' : 'private'} · {day(rating.updated_at)}
				</span>
			</span>
			<button
				data-umami-event="race-rating-change"
				type="button"
				class="inline-flex min-h-10 items-center rounded-md border px-4 font-bold hover:bg-secondary"
				onclick={() => (editing = true)}
			>
				Change
			</button>
		</div>
	{/if}

	{#if showForm && mine?.state === 'can-rate'}
		<form
			method="POST"
			action="?/rate"
			use:enhance={submit}
			class="mt-4 grid gap-6 rounded-lg border bg-card p-5"
		>
			<div>
				<h3 class="text-lg font-bold">{rating ? 'Change your rating' : 'Rate this race'}</h3>
				<p class="text-sm text-muted-foreground">
					You raced in it, so your opinion counts. 1 is poor, 10 is great.
				</p>
			</div>

			{#if problem}
				<p role="alert" class="flex gap-2 text-sm font-semibold text-destructive">
					<CircleAlertIcon class="size-4 shrink-0" />{problem}
				</p>
			{/if}

			<div>
				<label for="car_model" class="mb-1 block font-bold">Your car</label>
				{#if mine.cars.length === 1}
					<input type="hidden" name="car_model" value={mine.cars[0]} />
					<p id="car_model">{carName(mine.cars[0])}</p>
				{:else}
					<select
						id="car_model"
						name="car_model"
						required
						value={rating?.car_model ?? ''}
						class="min-h-10 w-full max-w-md rounded-md border bg-background px-3"
					>
						<option value="" disabled>Pick the car you drove</option>
						{#each mine.cars as car (car)}<option value={car}>{carName(car)}</option>{/each}
					</select>
				{/if}
				{#if errors.car_model}<p class="mt-1 text-sm text-destructive">{errors.car_model}</p>{/if}
			</div>

			{#each CRITERIA as c (c.key)}
				<fieldset>
					<legend class="font-bold">{c.label}</legend>
					<p class="mb-2 text-sm text-muted-foreground">{c.question}</p>
					<div class="grid max-w-lg grid-cols-10 gap-1 sm:gap-1.5">
						{#each { length: 10 }, i (i)}
							<label
								class="grid h-10 cursor-pointer place-items-center rounded-md border font-bold num hover:bg-secondary has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
							>
								<input
									type="radio"
									name={c.key}
									value={i + 1}
									required
									checked={rating?.[c.key] === i + 1}
									class="sr-only"
								/>
								{i + 1}
							</label>
						{/each}
					</div>
					{#if errors[c.key]}<p class="mt-1 text-sm text-destructive">{errors[c.key]}</p>{/if}
				</fieldset>
			{/each}

			<div>
				<label for="comment" class="mb-1 block font-bold">
					Anything else? <span class="font-normal text-muted-foreground">(optional)</span>
				</label>
				<textarea
					id="comment"
					name="comment"
					rows="3"
					maxlength={COMMENT_MAX}
					oninput={(e) => (commentLength = e.currentTarget.value.length)}
					class="w-full rounded-md border bg-background px-3 py-2">{rating?.comment ?? ''}</textarea
				>
				<p class="mt-1 text-right text-xs text-muted-foreground">{commentLength} / {COMMENT_MAX}</p>
				{#if errors.comment}<p class="text-sm text-destructive">{errors.comment}</p>{/if}
			</div>

			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="public"
					checked={rating?.public ?? true}
					class="mt-1 size-4 accent-primary"
				/>
				<span>
					<span class="font-bold">Public</span>
					<span class="block text-sm text-muted-foreground">
						Show your name, car and comment with your rating. Unticked, your scores only count in
						the averages.
					</span>
				</span>
			</label>

			<div class="flex flex-wrap gap-3">
				<button
					data-umami-event="race-rating-save"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
					disabled={busy}
				>
					{busy ? 'Saving…' : 'Save rating'}
				</button>
				{#if rating}
					<button
						data-umami-event="race-rating-cancel"
						type="button"
						class="inline-flex min-h-11 items-center rounded-md border px-5 font-bold hover:bg-secondary"
						onclick={() => (editing = false)}
					>
						Cancel
					</button>
					<button
						data-umami-event="race-rating-delete"
						formaction="?/unrate"
						formnovalidate
						class="ml-auto inline-flex min-h-11 items-center rounded-md px-3 text-sm font-bold text-destructive hover:underline disabled:opacity-50"
						disabled={busy}
					>
						Delete my rating
					</button>
				{/if}
			</div>
		</form>
	{/if}

	{#if reviews.length || hiddenCount}
		<ul class="mt-6 grid gap-3">
			{#each reviews as r (r.driver_guid)}
				<li class="rounded-lg border bg-card p-4">
					<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
						<p>
							{#if r.driver_guid}<a
									class="font-bold hover:underline"
									href={driverHref(r.driver_guid)}
								>
									{r.driver_name ?? 'Driver'}
								</a>{:else}<span class="font-bold">{r.driver_name ?? 'Driver'}</span>{/if}
							{#if r.car_model}<span class="text-sm text-muted-foreground">
									· {carName(r.car_model)}
								</span>{/if}
						</p>
						{#if r.updated_at}<p class="text-xs text-muted-foreground">{day(r.updated_at)}</p>{/if}
					</div>
					<dl class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
						{#each CRITERIA as c (c.key)}
							<div class="flex gap-1.5">
								<dt class="text-muted-foreground">{c.label}</dt>
								<dd class={['font-bold num', scoreClass(r[c.key])]}>{r[c.key]}</dd>
							</div>
						{/each}
					</dl>
					{#if r.comment}
						<p class="mt-3 whitespace-pre-line">{r.comment}</p>
					{/if}
				</li>
			{/each}
		</ul>
		{#if hiddenCount}
			<p class="mt-2 text-xs text-muted-foreground">
				{hiddenCount} private {hiddenCount === 1 ? 'rating counts' : 'ratings count'} in the averages
				only.
			</p>
		{/if}
	{/if}
</section>
