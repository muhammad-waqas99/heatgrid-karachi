# HeatGrid Karachi V3 feature audit

This checklist follows the owner's ten feature groups and the Architecture V3 core and stretch workflows. “Local browser” means the production build exercised with separate browser sessions against PostgreSQL migrations through a local Auth, Storage and PostgREST test transport. “Hosted” means the configured Supabase project with real accounts or the actual weather provider.

| Feature area | Existing implementation | Implementation and fixes in this branch | Verification boundary |
| --- | --- | --- | --- |
| Heat relief and water | Water, shade and cooling discovery. GPS and nearest ranking. Resource filters. Public station states, freshness and Realtime refresh with polling fallback. Shaded heat index and linked safety guidance. | Draggable trip and discovery pins, live OpenRouteService adapter with a labeled sample, route-side water stops, and device-persistent break reminders with snooze. | GPS and drag exercised locally. Hosted operator update and guest refresh exercised. ORS request/response and shortage ranking tested locally. A live route requires an ORS key. |
| Clean City | Garbage categories, severity, description, public-place confirmation and precise private coordinates. Sanitized map and report detail. Admin verification and rejection. | Pin dragging, GPS, numeric coordinate entry, and confirmation on each location change. Private before/after photos with expiring links. Private report transition history. | Local browser saved precise coordinates and attached a private image. SQL covers unauthorized upload and reads. Hosted schema lacks the new history and Storage migration. |
| Community action | Published event list and details, capacity and remaining slots, join and withdraw, roster, cancellation, completion and resolution of the linked report. Up to three eligible relief points within 1 km. | GPS/nearest event sorting, event-hour weather, crew checklists, and withdrawn registration history. | Local browser exercised competing joins, withdrawal, roster and lifecycle. SQL also exercises crew checklist access and canceled-event writes. A second hosted citizen was unavailable for the hosted race. |
| GIS | Interactive citywide Karachi map starting in Karachi East. Resource layers, local station and area search, and marker details. | Draggable origin, coverage and shortage cells on the admin map, accessible coverage labels, and ranked placement candidates with score factors. | Local scoring and distance rules tested. Zone population, activity and demand weights are simulated V3 inputs. |
| Weather and heat intelligence | Open-Meteo current conditions, feels-like and shaded heat index. Guest heat safety guidance and emergency link. | Humidity, hourly/daily forecasts, modeled heat alerts and suggested changes to outdoor activity, plus stale-provider states. | Live forecast and local parsing/fallback tested. A feed of official heatwave advisories is still outstanding. |
| Inventory and supplies | Inventory, movement ledger and restock tables and role policies. | Water in litres and ORS in sachets, balance setup, separate consumption, usage-rate and shortage forecasts, restock suggestions, paged movement history, and request/approve/reject/receive actions. | Local SQL and browser workflow exercised. Hosted stock requires migrations and demo inventory seed. |
| Citizen dashboard | Citizen sign-in, own submitted reports, joined cleanups and withdrawal. | Private display name and hydration settings, transition and withdrawal history, and requests for water stations, cooling shelters or supply shortages. | Local browser exercised profile save and shelter request. The database tests the same workflow's privacy and role boundaries. |
| Operator dashboard | Assigned station and authorized availability confirmations with version checks. | Water and ORS consumption, restocks, receipt, camp capacity/occupancy and operating hours. | Hosted confirmation, denied unassigned action and session routing tested. New controls tested locally. |
| Admin dashboard | Live city counts, review queue, cleanup management and roster access. | Station registration/editing, existing operator assignment, private partner directory, demand request review, coverage and placement, stock approval and aggregate CSV. | SQL covers writes and roles. Local browser checked partner creation, assignment, request review and stock approval. Public station relocation requires a fresh operator confirmation. |
| Platform | Guest mode, Supabase role-gated portals, Realtime/polling, theme controls and provider error states. | Private Storage, additional scoped RLS, and explicit loading/error states for new tools. | Hosted role routes, mobile theme controls and logout exercised. Local SQL and browser exercised separate identities. Hosted Storage verification needs the migration. |

## V3 document boundaries

The main V3 specification is the acceptance baseline. Its historical 146-item appendix contains later work. The application covers the three P0 journeys and adds CC05 photo evidence, CA06 crew tasks, CA07 forecast timing, route support, inventory and coverage. Historical work still includes an official alert feed, arbitrary-address geocoding, routing detour verification, verified citywide planning inputs, public registration, and external partner or government systems. Any historic report transitions that predate the new SQL have only their last recorded state in the timeline.

## Hosted database rollout

Apply these additive files in order to the existing seeded database with an authorized migration connection. Keep the previously applied migrations in the project history.

1. `012_stock_workflows.sql`
2. `013_private_evidence.sql`
3. `014_city_operations.sql`
4. `015_inventory_setup.sql`
5. `016_cleanup_tasks.sql`

Run `supabase/seed-stock.sql` separately if the seeded demo needs inventory balances and sample consumption. Its inserts are idempotent. The app reads the project URL and publishable key from the ignored `.env.local` file. Add `ORS_API_KEY` as a server-only value to enable live routes.

```powershell
npm.cmd run dev -- --port 3015
```

For repeatable automated verification, run `node --test tests/*.test.mjs`, `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build`. Set `HEATGRID_PGLITE_MODULE` to the installed PGlite module path before running `node tests/database/verify.mjs`.

## Verification results

- The Node suite passed 24 cases. Nine local database suites passed across a fresh migration replay.
- Lint, strict TypeScript and the production build passed. Two simultaneous sessions on native PostgreSQL competed for one slot. One joined and the other received PT409.
- The local production browser checked GPS with injected coordinates, manual and draggable pins, photo attachment, the stock workflow and history, coverage, CSV download, a foreground reminder with snooze, and crew checklist access.
- The hosted project accepted all three demonstration logins and enforced citizen and operator role boundaries. A hosted operator update appeared in the guest view, and the original status was restored. That confirmation updated the station timestamp and version.
- The hosted report journey tested exact coordinates, a duplicate-safe retry, pending and rejected privacy, and the rounded public projection. The hosted cleanup journey tested join, withdrawal, cancellation, and atomic completion. The QA run created two test reports and two QA-labeled cleanup events.
- The new database tables and Storage policies still require the hosted migration rollout. The hosted tests used one citizen login. Live OpenRouteService still needs its server key.
