# HeatGrid Karachi V3 integration checklist

Baseline audited on `feature/frontend` at `b65260a`. Architecture V3 pp. 1–17 take precedence over the historical plan and status files. Agent 2's backend snapshot is `f6c08bd`.

| V3 page | Requirement | Baseline | Evidence |
| --- | --- | --- | --- |
| 3–4, 9 | Guest map, relief filters, weather and list fallback | Partial | `CityMap` and `ReliefMap` used local fixtures. Agent 2 provides `useCityData` and `/api/weather`. |
| 4, 8–9 | Trip and safety | Partial | `TripPlanner` has a labelled Saddar route and manual pins. Safety is public. Routing handler is missing. |
| 7, 9 | Sign-in, role redirects and logout | Partial | `Workspace` had preview switches only. Backend `useSession` resolves profiles and ends sessions. |
| 7 | Citizen signup | Verified configuration | V3 disables public signup. `supabase/config.toml` disables both signup switches. |
| 4, 6–9 | Citizen report, private detail and activity | Partial | `ReportForm` and `Community` wrote in memory. `submit_report` and owned reads exist on the backend branch. |
| 4, 7–9 | Public report visibility | Partial | Baseline UI filtered preview status. `get_city_layers` projects sanitized reports. |
| 6–9 | Community list, detail, join/leave and nearby relief | Partial | Baseline UI used fixture events. Backend adapters and migrations 009/011 available. |
| 7–9 | Operator assigned station and status update | Partial | Demo-only form in `Staff`. `confirm_station` and protected scope exist. |
| 6–9 | Admin reports, cleanup coordination and roster | Partial | Demo-only staff tabs. Backend checks version, role and transaction boundaries. |
| 3, 17 | Realtime and backend role checks | Blocked for hosted | Local SQL and sync suites available. Hosted URL, publishable key, seeded accounts and provider access absent. |
| 6, 8, 16 | Evidence, inventory writes, coverage and routing | Missing or deferred | No evidence migration, usage/restock write adapters, route handler or coverage engine on audited backend snapshot. |
| 11 | Approved brand and themes | Verified assets | Checked V3 p. 11 against the emblem, favicon and theme tokens. |


## Verification after integration

**Verified** refers to the evidence and environment listed in the row. **Partial** includes a working local flow with a provider or deployment check still outstanding.

| V3 pages | Route or requirement | Final status | Data path and verification |
| --- | --- | --- | --- |
| 3–5, 9 | `/` guest stations, Karachi East discovery, resource and waste filters | Verified locally | `CityMap` reads `LiveProvider` → `useCityData` → `stations` and `get_city_layers`. Guest station read passed in Chrome through the SQL-backed bridge. Tile retry, list selection, keyboard, mobile sheet and OSM attribution checked with browser fixtures. |
| 2–4, 8–9 | `/trip` pins, profile, relief shortlist and reminders | Partial | `TripPlanner` preserves the labelled Saddar route, city context, pin input and foreground reminder. Demo browser flow passed. Live ORS handler and key are missing. |
| 9, 17 | `/safety` | Verified locally | Public guide rendered at all tested widths and both themes. Browser located the 1122 call link. |
| 5, 7, 9 | `/login`, `/signup`, account menu and logout | Partial | `Workspace` uses Agent 2's `useSession` and role redirects. Test bridge exercised rejected credentials, citizen/operator/admin sign-in, logout and protected-route gating. `/signup` explains the invite-only pilot requirement in p. 7 and both signup-disabled settings. Hosted Auth and owner-provisioned accounts are required for deployment verification. |
| 4, 6–9 | `/reports/new`, `/reports/[id]`, `/my-activity` | Verified locally | `ReportForm` → `submitReport` → `submit_report`. Citywide valid public-location input, pending write, refresh persistence, private owner text, denial for a guest and a different citizen verified. `getOwnActivity` reads owned reports and memberships. Public detail uses sanitized RPC records. `report-workflow.sql` checks invalid inputs, idempotency and role denial. |
| 4, 6–9 | `/cleanups`, `/cleanups/[id]` | Verified locally | `get_city_layers` gives published event, slots and aggregate membership. `EventDetails` → `setParticipation` → `set_participation`. Join, full event, withdrawal and refresh persistence passed through the bridge. Nearby relief excludes stale/closed points and shows distance, source and age. Concurrency lock behavior requires a native PostgreSQL run. |
| 7–9 | `/operator` assigned camp | Verified locally | Profile assignment plus `stations` snapshot → `confirmStation` → `confirm_station`. Changes persisted after reload. `station-status.sql` denied updates outside assignment and verified stale-version handling. |
| 6–9 | `/admin` monitoring, review and cleanup lifecycle | Verified locally | `getCommunity` reads protected report/event rows. Staff actions use `review_report`, `create_cleanup`, `manage_cleanup` and authorized roster reads. Browser verified publication, event creation, roster, cancellation and atomic completion with linked report resolution. `permissions.sql` and workflow suites cover denied actions. |
| 3, 7, 17 | Realtime, secure reads and writes, recovery | Partial | SQL suites applied 001–009 and 011 in an isolated database under test roles with claim stubs. `relief-sync.test.mjs` verified event coalescing, stale-response suppression and snapshot retention. Hosted Realtime transport and live REST/RLS still need the configured project. |
| 3, 8 | `GET /api/weather` | Verified locally | The existing Open-Meteo endpoint returned 200 during browser runs. Later 503 responses exercised the unavailable state. Weather tests cover stale model time and shaded heat index. |
| 6, 8, 16 | Evidence, inventory/restock writes, coverage and routing | Missing or deferred | Evidence migration and Storage setup, stock write adapters and coverage functionality are outside the verified P0 flows. Enable only with the backend owner. |
| 11, 17 | Identity, responsive layout and chart accessibility | Verified locally | V3 mark and brand tokens checked. Agent 1 retained Leaflet and the existing reduced-motion GSAP patterns. Citizen report and cleanup charts, admin distributions and operator resources use snapshot counts and labelled bars. Checked solid text and control pairs in both themes. |

## Check results and test boundaries

- `npm run lint`, `npm run typecheck` and `npm run build` passed.
- 18 contract, session-profile, validation, weather, freshness and sync tests passed. Node emitted its existing module-type warning for the TypeScript test imports.
- Five SQL suites passed in PGlite using the backend verification harness. These applied the real migrations and exercised RLS, station status, report and cleanup workflows, and public projections.
- A local browser bridge exercised the app's existing Supabase SDK adapters against those PostgreSQL migrations. It simulated Auth and the Data API transport. Hosted Supabase sign-in, REST and Realtime have no passing results in this checkout.
- Chrome fixture-mode checks covered 12 routes at nine widths from 320–1920 px in each theme, plus staff sub-tabs. The fixture scenario covered report submission, moderation, cleanup creation, join, withdrawal and resolution, station updates, the trip reminder and the safety link.
- Native two-connection capacity test requires `HEATGRID_TEST_PSQL`, `HEATGRID_TEST_PG_PORT` and an isolated PostgreSQL database. PGlite verified the full-capacity rule, but cannot establish the native race result.
- Critical opaque text pairs cleared 4.5:1 and the corrected input border cleared 3:1 against its surface in each theme. This check covers the tested solid colors.

## Remaining deployment checks

1. The agreed Supabase project URL and public publishable key belong in untracked `.env.local`. Seed confirmed citizen, second citizen, operator and admin accounts using the backend setup instructions. These unblock hosted password sign-in, permissions, persisted writes and separate-session Realtime verification. Hosted signup should remain disabled for the pilot.
2. The route endpoint and server-only ORS key are required for live trip lines. Keep the named sample available for demos and provider failure.
3. Verify Open-Meteo from the deployment environment and check map tiles on a device. The browser tests used Chrome emulation and exercised tile and location failures.

## Integration branch verification

The integration branch includes both published feature branches. The map opens in Karachi East and accepts records and pins across the V3 demo area. It applies freshness and availability separately, including for unknown resources. Cleanup details use the shared nearest-three and 1 km rules. The labelled trip example now measures distance to line segments and orders eligible stops along the line.

| Check | Result on integration |
| --- | --- |
| All 12 UI routes, including the invite-only signup page | Passed local Chrome checks in desktop light and mobile dark. Citywide lookup, theme switching, the named trip, map tile failure and guest safety were exercised. |
| Station, reporting and cleanup browser journeys | Passed using separate browser contexts and a local test transport connected to the real migrations. Checks covered confirmation and guest refresh, private report and admin verification, event creation, membership, withdrawal, roster, cancellation, completion and logout. |
| Database authorization, repeat requests and atomic writes | Five PostgreSQL suites passed. A separate native two-connection PostgreSQL run confirmed that a competing last-slot join waited for the lock and returned a capacity conflict. |
| Automated checks | 19 Node tests, lint, strict type checking and production build passed. |
| Weather | The production app returned 200 from Open-Meteo. The local browser run also exercised the service-unavailable display with a controlled 503. |
| Hosted Supabase guest access | Passed with the demo project. The Data API returned 12 seeded stations, 3 public reports and 1 scheduled cleanup. Raw reports, events, profiles and rosters, plus all six write RPCs, returned 401 for a guest. The station and city Realtime subscriptions connected. |
| Hosted signed-in workflows | Pending demo logins for citizen, second citizen, operator and admin. Station broadcasts after a write, persisted reports and cleanup actions, signed-in role boundaries, logout and the hosted last-slot race still need live account tests. |

Create an ignored `.env.local` from `.env.example` and enter the authorized project URL and publishable key. Keep the passwords in the approved local credential source or enter them in the browser. Start with `npm ci` and `npm run dev`. An environment without Supabase settings opens the labelled preview. With the demo project configured, the production build passed live guest browser checks at 1440 px in light mode and 390 px in dark mode.
