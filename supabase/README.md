# HeatGrid Karachi database and Auth

On a fresh Supabase project, apply `001` through `009`, then `011` through `016` in order. The sequence skips `010`. The last five migrations add stock workflows, private evidence in Supabase Storage, city operations and report history, inventory setup, and volunteer tasks.

On an existing project, compare migration history with the installed objects before applying missing files. The HeatGrid demo received `012`–`016` through SQL Editor. It had no CLI migration history table during verification. Avoid replaying installed migrations when linking a CLI workspace.

## Authorized demo setup

1. Use the agreed isolated Supabase demo project. For a local Supabase CLI stack, `supabase start` and `supabase db reset` apply the migrations. For the hosted project, apply the files through the project’s migration workflow. The CLI config disables signup and anonymous Auth locally. Apply the equivalent Authentication settings on the hosted project before testing.
2. In Supabase Auth, create three confirmed password accounts through the owner console and copy their user IDs. Keep passwords in the authorized account handoff. Never place them in source files or SQL.
3. Set the three session values below and execute the contents of `seed.sql` in the same SQL session. In the SQL Editor, the settings and the seed can be sent in one query. Substitute only the demo IDs.

   ```sql
   select set_config('heatgrid.demo_citizen_id', '<citizen UUID>', false);
   select set_config('heatgrid.demo_operator_id', '<operator UUID>', false);
   select set_config('heatgrid.demo_admin_id', '<admin UUID>', false);
   ```

   The seed is transactional and uses fixed demo IDs for stations, reports and events. Reapplying it preserves existing records. It rejects an existing profile with a different role or assignment. Reconfirm the stations and review event dates before a later rehearsal.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in untracked `.env.local`. Use the public `sb_publishable_` key. Reload the dev server after changing these values. Agent 1 can import the runtime `useSession` from `@/hooks/useSession` and use `roleHomePaths` after sign-in. `get_city_layers` returns the public contract and `confirm_station` accepts the existing wire arguments.
5. For simulated supply data, run `seed-stock.sql` after the station and operator seed. A fresh demo has two balances per station and three opening or usage entries per balance. Keep this step out of production.
6. For hosted capacity tests, use two distinct confirmed Auth users with citizen profiles and no assigned station. Keep their credentials in local, ignored configuration.

## Verification

Run `node --test` for frontend contract and profile mapping tests. The SQL suites under `tests/database` exercise PostgreSQL permissions, the confirmation transaction, public projections and repeatable seeding. Run them in an isolated empty database. The PGlite harness uses local test roles and JWT claims, with no hosted project connection.

On PowerShell, install the runner outside the repository and point the harness to its module.

```powershell
$testRuntime = Join-Path $env:TEMP 'heatgrid-database-tests'
npm install --prefix $testRuntime --no-save --no-package-lock @electric-sql/pglite@0.3.15
$env:HEATGRID_PGLITE_MODULE = Join-Path $testRuntime 'node_modules/@electric-sql/pglite/dist/index.js'
node tests/database/verify.mjs
```

In the authorized Supabase environment, verify all three accounts and a guest through the actual Data API. Verify that private report, membership and evidence rows fail for the wrong identity. Stations are the only app table in the Postgres Changes publication. Public report state changes and participation changes send an empty city-layer Broadcast signal. Pending and rejected reports do not send a public signal.

### Native two-session capacity check

Use a disposable localhost PostgreSQL instance with a `heatgrid_cleanup_test` database, an owner connection as `postgres`, and migrations applied. Initialize the local Auth roles and `auth.uid()` using the setup in `tests/database/verify.mjs` when running the test outside Supabase. Set `HEATGRID_TEST_PSQL` to the `psql` executable and `HEATGRID_TEST_PG_PORT` to the instance port, then run `node tests/database/cleanup-race.mjs`. The test holds the first join transaction open, confirms the second waits on a database lock, then checks that only one reservation committed.

## Additional showcase data

Run `node --env-file=.env.local supabase/seed-demo.mjs` against the authorized demo. Set `HEATGRID_CITIZEN2_EMAIL`, `HEATGRID_CITIZEN2_PASSWORD`, `HEATGRID_ADMIN_EMAIL` and `HEATGRID_ADMIN_PASSWORD` in ignored local configuration. The script uses authenticated RPCs to create eight labelled demonstration reports and four future cleanup events with stable IDs. Repeating the command preserves existing records. Two pending reports stay private to the test citizen, two are verified, and four are scheduled for cleanup. Existing events keep their dates on reruns.

## Private report photos

Apply migrations through 017 together with this application version. In addition to the two public Supabase variables, set **server-only** `SUPABASE_SERVICE_ROLE_KEY` and a random `CRON_SECRET` in the server environment. Never prefix either with NEXT_PUBLIC. The private heatgrid-evidence bucket and original read policies come from 013. Migration 017 disables direct client uploads. The Node route checks the caller's bearer token and their RLS-visible report or completed cleanup, decodes images with Sharp and uses the service credential only for private storage writes and expired-object maintenance. Signed reads last 60 seconds. Previously stored images aren't re-encoded.

A report saves first. Up to three site images can follow. Failed uploads can be retried with the same ID or attached later from the saved report. Only an admin can add the after photo for a completed cleanup. Storage errors never delete an accepted report. After 15 minutes an unlinked upload cannot be attached. The daily Vercel cron calls GET /api/evidence with the cron bearer secret to remove up to 100 unlinked objects older than one hour. On other hosts schedule that same authenticated request. Monitor failures and backlog. Never delete storage rows with SQL.

For staging, verify submission and reload with two citizens and an admin. Check that an unrelated user cannot list or sign a photo. Verify expiration, failed upload recovery, and scheduled cleanup in a disposable project. Preview files remain in memory only.
