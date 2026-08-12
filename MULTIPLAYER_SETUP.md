# Loutris multiplayer setup

Loutris now uses Supabase Auth, PostgreSQL RPCs, and Supabase Realtime for Ranked and Casual human-vs-human matches. Classic, Daily, Practice, and Training remain available locally; bots are not used by Ranked or Casual.

## 1. Create a Supabase project

1. Create or select a Supabase project.
2. In **Authentication → Providers**, enable Email.
3. Configure the site URL and redirect URLs for local development and production.
4. Keep email confirmation enabled for production unless your rollout process requires otherwise.

## 2. Configure frontend-safe values

Only these values belong in the browser:

```text
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Copy `.env.example` to your hosting provider's environment configuration. Never set `SUPABASE_SERVICE_ROLE_KEY` or any private key in frontend variables.

For local static hosting, generate the ignored runtime file with `npm run generate:runtime-config`. It safely falls back to an unconfigured offline mode when variables are missing. The app does not crash when Supabase values are absent.

## 3. Apply the database migrations

From a local Supabase CLI project:

```powershell
supabase db reset
```

For an existing remote project, apply these files in order through the Supabase CLI or SQL editor:

```text
supabase/migrations/0001_core_profiles_words.sql
supabase/migrations/0002_multiplayer_tables.sql
supabase/migrations/0003_rls_grants_views.sql
supabase/migrations/0004_matchmaking_rpc.sql
supabase/migrations/0005_match_lifecycle_rpc.sql
supabase/migrations/0006_social_history_cleanup.sql
```

`supabase/schema.sql` is the canonical clean-project bootstrap generated from the same chain.

Then seed the word pool:

```powershell
node scripts/generate-word-seed.js
```

Apply `supabase/seed.sql` after the schema. Ranked/Casual cannot start until the 4-, 5-, and 6-letter word pools exist.

The migration includes a guarded optional `pg_cron` cleanup job. If the project does not permit `pg_cron`, `expire_due_matches()` is still called defensively by matchmaking, state reads, guess submission, and forfeits. Configure an external scheduled invocation if you want cleanup to run even when no player is active.

## 4. Configure Realtime

The migration adds these tables to the `supabase_realtime` publication when available:

- `match_events`
- `player_presence`
- `match_challenges`

In **Database → Replication**, verify the tables are present. In **Project Settings → API**, verify the frontend origin is allowed for Realtime/WebSocket connections.

Realtime is an event delivery mechanism, not the authority. On every reconnect the client calls `get_match_state()` and rebuilds the board from the server snapshot.

## 5. Run locally

Serve the repository over HTTP:

```powershell
python -m http.server 8080
```

Open `http://127.0.0.1:8080/` in two separate browsers or devices. Create two authenticated accounts with different usernames.

Test in this order:

1. Sign in on both devices.
2. Open Duel → Ranked or Duel → Casual on both devices.
3. Confirm both remain in a real searching state until another authenticated player joins.
4. Confirm the match-found card shows the real opponent.
5. Submit valid guesses and refresh one browser. The board must recover from Supabase.
6. Close one browser and confirm the opponent sees a disconnect/grace state.
7. Reopen before grace expires and confirm the match resumes.
8. Let a grace period or server turn deadline expire and confirm the server finalizes the result.
9. Confirm Ranked Elo changes once, Casual Elo does not change, and both players receive immutable history rows.
10. Add each account as a friend, accept the request, and send/accept a cross-device challenge.

## 6. Deployment

Deploy the static repository to Cloudflare Pages, Netlify, Vercel, or another static host.

Configure:

```text
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

The host must serve `index.html`, `js/`, `css/`, and `assets/` over HTTPS. Keep the existing `_headers` security policy and verify that `connect-src` allows `https://*.supabase.co` and `wss://*.supabase.co`.

After deployment:

1. Add the production URL to Supabase Auth redirect/site URLs.
2. Open two production sessions with separate accounts.
3. Repeat the two-device smoke test.
4. Confirm the browser bundle contains no service-role/private key.
5. Confirm missing or invalid configuration produces an offline-safe screen instead of a crash.

## Troubleshooting

- **Cloud connection is not configured**: set both frontend-safe variables and rebuild/redeploy.
- **Email confirmation loop**: confirm the account email, then sign in again; verify the redirect URL.
- **No word pool**: apply the generated `supabase/seed.sql` after the migrations.
- **Queue never matches**: use two different authenticated accounts, the same mode, and the same word length. Ranked range starts at ±200 Elo and widens server-side to ±300, ±400, and ±600 based on wait time.
- **Realtime shows reconnecting**: check the browser network panel for WebSocket access, the Supabase project status, Realtime publication, and CSP `connect-src`.
- **A refresh loses the board**: inspect `get_match_state()` permissions and the participant rows. The browser never restores authoritative state from localStorage.
- **RLS errors**: do not grant direct writes to multiplayer tables. Apply the migrations in order and use the approved RPCs.
- **Stale presence**: verify `player_presence.last_heartbeat_at`, call `expire_due_matches()`, and check the optional scheduler.
- **Database concurrency checks unavailable**: the repository's Node tests cannot prove PostgreSQL RLS, locking, or two-session behavior. Run the SQL and two-device checks against a disposable Supabase project before enabling public Ranked play.

## 7. Launch checks

Run the repository checks:

```powershell
npm run check
```

If the Supabase CLI is available:

```powershell
supabase db reset
supabase test db
```

Report database checks as unavailable—not passed—when no disposable/local Supabase project is available.

## 8. Security boundary

The browser can submit a proposed guess and an idempotency key. It cannot choose the answer, turn, row, winner, result, timer, Elo, XP, or history. The server validates and commits those decisions inside PostgreSQL transactions, and the client only renders the committed snapshot/events.
