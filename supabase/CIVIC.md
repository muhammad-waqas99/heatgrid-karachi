# Reports and community cleanups

## Connect a test project

Apply migrations through 020_civic_workflow.sql in order to an authorized Supabase test project. Existing reports are backfilled from report_status_history. Standalone cleanup events can now have a null report_id. A public report keeps its existing five map statuses. Use civic_view for detailed stages, since a verified public pin can already be assigned or awaiting approval.

Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for that project. Set SUPABASE_SERVICE_ROLE_KEY **only on the Next server** for the private image decoder and Storage writes. Configure a server-only CRON_SECRET and schedule an authenticated GET to /api/evidence using that bearer secret to sweep interrupted uploads older than one hour. Each run removes at most 100 orphans. Restart after configuration changes.

Use normal sign-in with separate citizen, operator and admin profiles. Quick Demo Access remains an isolated preview. The coordinator is an assigned operator. Give each operator a distinct display name in Assigned fieldwork. Citizens can opt in to public event names in My Activity. Reminders are in-app within 24 hours of an event.

## Review loop

1. Submit a report as a citizen. Open My Activity to see the stage and reply to requests.
2. In City operations open Reports, verify, then assign an operator or schedule a cleanup. Admins can also publish proposals from Cleanups. Check the public meeting point before publishing.
3. Register citizens before the start. At or after the start the assigned coordinator or admin records each attendance result. Start work, upload a completion image, then submit the outcome.
4. Check the evidence as admin. A return needs a fresh photo. Approval closes the linked report and event together. The event summary is public. Completion evidence is private and only approved rounds become visible to the reporter. Reopening sends the issue back for review.

## Local regression checks

Run node --test tests/*.test.mjs and node tests/database/verify.mjs with HEATGRID_PGLITE_MODULE pointing to PGlite's dist/index.js. The SQL suites use separate JWT claims under authenticated and anon and roll back test transactions.

To include the Chrome test, run a separate Next dev server on 127.0.0.1 port 3006 using the isolated environment described in tests/database/civic-browser.mjs. Set HEATGRID_CIVIC_BROWSER=1, CHROME_CHANNEL=chrome and NODE_PATH to the local Playwright installation's node_modules when running verify.mjs. Only the test browser intercepts requests. It substitutes sessions, REST transport and in-memory image storage while running workflow decisions and access checks in PostgreSQL. External map tiles are blocked. The evidence API test exercises the actual Next handler with simulated Supabase responses.

Before rollout, repeat the review loop with hosted Auth, Storage, signed URL expiry, concurrent registrations, cross-account access and sign-out/sign-in persistence.
