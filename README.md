# Syndicate Motorsport Hub

Syndicate Motorsport's website and data: results from our Assetto Corsa servers, driver profiles with ELO, licences and achievements, Discord and Steam sign-in, the race calendar from Discord, and the yearly Wrapped.

The results part collects every session result from our Assetto Corsa Server Manager servers, stores it in Supabase and shows it on the SvelteKit website.

```
AC Server Manager (several servers)  ──scraper──▶  Supabase (Postgres)  ──▶  SvelteKit website
  /results?page=N                   (hourly,       sessions, results,        sessions, drivers,
  /results/download/<file>.json      GitHub Action) laps, events, …           tracks, servers
```

## How it works

- **Servers** are rows in `public.servers` (seeded in the first migration). To add a server, insert a row; set `enabled = false` to stop scraping and hide it.
- **Scraper** (`scraper/`, TypeScript): reads each enabled server's results list, newest first, and stops after two pages that contain only sessions it already has (`--full` walks every page). New files are downloaded, parsed and imported in one transaction per file.
- **Same file on two servers**: files are fingerprinted (SHA-256). A byte-identical copy is stored only as a session row pointing at the original (`duplicate_of`); its laps and results aren't stored twice. Sessions are identified by server + file name, so different sessions with the same file name on different servers are kept apart.
- **File format differences** (Version 0, 5 and 7) are handled in `scraper/parse.ts`: `null` arrays, `999999999`/`0` "no lap" values, penalties in nanoseconds, version-0 timestamps that are not Unix times, repeated car IDs, drivers listed twice in a result, weather only from Version 7.
- **Track names, years and layouts** are inferred from folder names (`scraper/tracks.ts`, e.g. `albi1967` → Albi, 1967; `nurburgring1967 / sudschleife` → Nürburgring, 1967, Südschleife) and stored in `public.track_info`. To correct one, edit the row in the Supabase table editor and set `source` to `manual`; the scraper never overwrites manual rows. `bun run scrape --tracks-only` re-runs the inference without scraping.
- **Real circuits** (`scraper/circuits.ts`, `bun run sync:circuits`): each track folder is matched to the real circuit on Wikidata, and its opening year, location, Wikipedia summary and a photo (with its credit and licence) are copied into `public.circuits` for the track pages. Only motorsport tracks in the track's country count, so fictional tracks stay unmatched. Mods correct matches, mark fictional tracks and add the racingcircuits.info page on `/admin/circuits`; the sync never re-matches those. The first run looks up every track and takes a while (Wikimedia rate-limits); the hourly workflow works off a backlog 8 minutes at a time.
- **Statistics** (`lap_records`, `driver_stats`, `track_stats`) are materialized views, refreshed at the end of every scrape.
- **Track of the Day** (`/track-of-the-day`): a daily guessing game with the circuits we have raced at. The first visitor after midnight (German time) picks the day's circuit (`track_game_today()`). Needs `SUPABASE_SERVICE_ROLE_KEY`, because the answer isn't readable with the public key. Mods change today's track and reset the round, the leaderboard or the whole game on `/admin/track-of-the-day`. Correct a circuit's match on `/admin/circuits`; to leave one out, add its Wikidata id to `track_game_excluded` in the Supabase table editor. XP values are in `xp_rules` (`game_…`).
- **Website** reads with the public anon/publishable key. Row level security allows reading only; only the scraper (database connection string) can write.

## Setup

1. Install [Bun](https://bun.sh) (the project uses Bun for everything: packages, scripts and tools; there is no npm), then `bun install`
2. Copy `.env.example` to `.env` and fill in the values from the Supabase dashboard.
3. Create the tables in your Supabase project: `bun run db:push`
4. Import everything: `bun run scrape` (the first run imports all sessions, about 1–3 minutes plus download time)
5. Start the website: `bun run dev`

## Scheduled scraping

`.github/workflows/scrape.yml` runs the scraper every hour. Add the `DATABASE_URL` repository secret (Settings → Secrets and variables → Actions) with the **Session pooler** connection string. You can also start it manually from the Actions tab, optionally with a full walk of all pages.

## Commands

| Command                                     | What it does                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `bun run scrape`                            | Import new sessions from all enabled servers                                                 |
| `bun run scrape --server server-1`          | Only one server (repeatable)                                                                 |
| `bun run scrape --full`                     | Walk every list page instead of stopping at known sessions                                   |
| `bun run scrape --reimport`                 | Delete all imported sessions and import everything again (after parser changes)              |
| `bun run scrape --cache-dir .cache/results` | Keep downloaded files on disk and reuse them                                                 |
| `bun run dev`                               | Website dev server                                                                           |
| `bun run check` / `bun run test`            | Type checks / unit tests                                                                     |
| `bun run sync:circuits`                     | Match new tracks to real circuits (`--rematch`, `--refresh`, `--only <folder>`, `--dry-run`) |
| `bun run db:local`                          | Local Supabase in Docker (then `supabase db reset` applies migrations)                       |
| `bun run db:types`                          | Regenerate `src/lib/database.types.ts` from the local database                               |
| `bun run db:push`                           | Apply new migrations to the Supabase project in `DATABASE_URL`                               |

Run the tests with `bun run test`, not `bun test`: `bun test` starts Bun's own test runner instead of Vitest.

## Deploying the website

The site is deployed on Vercel with `@sveltejs/adapter-vercel`. Vercel installs with Bun (it finds `bun.lock`) and builds with `bun run build`. Because the build runs on Bun, the server functions run on Vercel's Bun runtime too (`vercel.json` turns it on). Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as environment variables there.
