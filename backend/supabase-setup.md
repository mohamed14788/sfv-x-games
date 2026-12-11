# Free backend for SFV-X Games — Supabase setup (no paid step)

**Choice: Supabase Free tier.** Verified against Supabase's own pricing page
via independent comparisons dated Nov 2026 (fastero.com, stacksfree.com,
devgems.io, swanbase.co — all read the official pricing page in Nov 2026):

| Free tier item | Limit |
|---|---|
| Price | **$0 / month** |
| Database | 500 MB Postgres per project |
| API requests | Unlimited (as listed) |
| Monthly active users | 50,000 |
| Egress | 5 GB (+ 5 GB cached) |
| File storage | 1 GB |
| Active projects | 2 |
| **Catch to know** | **Free projects pause after 1 week of inactivity** (restore with one click in the dashboard, data is kept). No automatic backups on Free. |

That is far more than this site needs: the tables hold only small numbers
(plays, rating sums, per-visitor totals) — a few thousand rows at most.

**Why not Firebase / Neon / etc.?** Supabase was picked because it gives a
real Postgres database + an auto-generated REST API + Row Level Security in
one free project, and the site's JavaScript talks to it with plain `fetch`
— no SDK, no build step, no server to run. If Supabase ever stops fitting,
the site keeps working in localStorage-only mode (see below); nothing
breaks.

## What the backend adds (and what works without it)

| Feature | Without backend (works today, localStorage only) | With backend |
|---|---|---|
| Play counts | Real, but per-device only | Real, site-wide totals shared by all visitors |
| Ratings (avg + count) | Real, your own rating only | Real average + count from all visitors |
| Most Popular order | By this device's plays | By site-wide plays |
| Leaderboard — games | Works (this device) | Works (site-wide) |
| Leaderboard — players | Shows an honest "switch on the backend" note | Real top-10 players by total plays |
| Achievements | Works (this device) | Works (this device; progress is local by design) |
| Profile (name/avatar/stats) | Works (this device) | Same, + name appears on the players board |

**The backend is optional, never blocking.** If Supabase is paused, down,
or not configured yet, every page falls back to localStorage silently.

## Setup — 15 minutes, from a computer (not the phone)

### Step 1 — Create the free project
1. Go to **https://supabase.com** → **Start your project** → sign in
   (GitHub sign-in is fine).
2. **New project** → name: `sfv-x-games` → set a **Database password**
   (write it down somewhere safe; it is NOT used by the site, only by you
   in the dashboard) → pick the nearest region (e.g. EU Central) →
   **Create new project**. Wait ~1 minute.
3. No card, no payment, no upgrade — stay on the **Free** plan. If any
   screen asks for a card, stop: you are on the wrong screen.

### Step 2 — Create the tables (one paste)
1. Left menu → **SQL Editor** → **New query**.
2. Open `backend/schema.sql` in this package, copy the WHOLE file, paste it
   into the query box → **Run**.
3. You should see "Success. No rows returned." — the 4 tables, the RLS
   policies and the 3 functions are created.

### Step 3 — Copy the TWO values into the site (the only place)
1. Left menu → **Settings** (gear) → **API**.
2. Copy **Project URL** (looks like `https://abcdefghijklm.supabase.co`)
   and the **anon `public`** key (long string starting `eyJ…`).
3. Open `games/02-Games/sfvx-data.js` in the repo (mobile browser edit)
   and fill in the config block at the top:
   ```js
   var CONFIG = {
       SUPABASE_URL: "https://abcdefghijklm.supabase.co",
       SUPABASE_ANON_KEY: "eyJhbGciOi..."
   };
   ```
   **Nothing else needs editing.** `games.js`, `videos.js` and
   `game-player.js` all read these values through `sfvx-data.js`.
4. ⚠️ **Use ONLY the `anon public` key.** Never paste the `service_role`
   (secret) key into any site file — it bypasses all security and must
   never leave the dashboard.

### Step 4 — Test it live (2 minutes)
1. Open the live games page, play any game, give it a star rating.
2. Back in Supabase → **Table Editor** → `game_stats` → you should see a
   row for that game with `plays = 1` and your rating counted.
   `visitor_activity` should have one row (your anonymous visitor id).
3. Open the page in a different browser / private window, play the same
   game: the play count on the card should now be **2** — that is the
   shared backend working.

### Step 5 — If the project pauses (Free-tier behaviour)
Free projects pause after **1 week with no activity**. Symptom: counts
stop updating site-wide (the site itself keeps working locally — nothing
breaks, no error is shown to visitors). Fix: open the Supabase dashboard →
the project banner offers **Restore / Unpause** → one click, data intact.
Tip: opening the dashboard once a week, or any visitor activity, keeps it
awake. If the site ever outgrows Free, the only paid step is Supabase Pro
($25/mo) — nothing in this design needs changing to upgrade.

## How the site talks to Supabase (for the curious)
- Plain `fetch` to `https://<project>.supabase.co/rest/v1/...` — no SDK.
- Reads: `GET game_stats` (batch, only for games on screen) and
  `GET visitor_activity?order=total_plays.desc&limit=10`.
- Writes: `POST rpc/increment_play`, `rpc/submit_rating`,
  `rpc/set_display_name` — server-side functions that keep the aggregates
  honest (one rating per visitor per game; plays counted once per session
  per game by the JavaScript session dedupe).
- Security: RLS is ON; the anon key can only **read** the two aggregate
  tables. There is no direct INSERT/UPDATE policy, so a visitor cannot
  forge numbers by calling the API by hand — only the vetted RPCs write.
