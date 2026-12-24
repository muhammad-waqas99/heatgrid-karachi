# HeatGrid Karachi dashboard QA

The dashboard changes build on `integration/heatgrid-v3` at `96f39d0`. The browser checks ran in Chrome against a local Next.js production build. “Hosted” refers to the authorized demo Supabase project and actual weather provider used by that build. No app deployment or database migration was performed.

## Design and integration

- The desktop rail and mobile navigation share the same routes and account menu. Theme preference survives reloads. The map comes first on narrow screens. GSAP animates selected place details, metrics, charts and work queues with reduced-motion support.
- `components/Dashboard.tsx` supplies KPI tiles, records and the city status ring. `components/WeatherCard.tsx` shows the Open-Meteo observation, model age, feels-like temperature, humidity and shaded heat index. Status counts are last reported values. The separate fresh counts use the existing eligibility rules.
- Station, event and moderation charts use current authorized snapshots from `useCityData`, `useReliefData` and the admin reads. The citizen charts use the signed-in user's records. Availability and capacity have counts and keyboard-accessible tooltips. No historical trend was inferred from a snapshot.
- Admin coverage loads `components/ZoneDepth.tsx` on request. The 3D columns show simulated demand scores and coverage classes for the planning grid. A static chart covers reduced motion, small screens and missing WebGL. Leaflet remains the interactive street map.
- The station directory links pins to records. The report form and private detail show exact saved coordinates. The public detail uses only rounded coordinates. Event cards, status timelines, stock balances, emergency guidance, forms and authentication screens use the same theme tokens.

## Reproduced defects

| Symptom | Evidence and change | Local | Hosted |
| --- | --- | --- | --- |
| Route cut through Saddar blocks | The old fixed sample was three vertices. `lib/fixtures/development.ts` now includes distinct recorded OSRM walking and car samples with OpenStreetMap attribution. `components/ReliefMap.tsx` draws the supplied vertices without simplification or pin connectors. `components/TripPlanner.tsx` keeps the original pins, displays endpoint offsets and refreshes stops after a live reroute. GeoJSON order was already correct. | Passed with recorded responses | Blocked for live OpenRouteService |
| Generic City Operations failure | The role and main queries succeeded. Optional tables returned HTTP 404. `lib/operations.ts` now identifies schema-cache errors. `lib/city.ts` exposes independent report and cleanup results while retaining the existing aggregate contract. `components/LiveProvider.tsx` isolates snapshots per user, and the admin view keeps healthy panels available. These are browser-side adapters. | Passed with each core query failed in turn, then recovered | Passed for healthy panels and missing-table retry. Missing operations remain blocked |
| Overlapping pins | Adjacent stations shared a hit target at overview zoom. Markers now tilt away from one another with their tips anchored at the geographic point. | Passed for pin selection and coordinate storage | Passed for both Saddar markers, linked table and mobile tap |
| Heat index and low contrast | Display values now use one decimal. Dark map credit text uses a matching surface. The selected shade control measured 4.38 to 1 before the final color adjustment. | Passed. Minimum sampled text contrast was 4.93 to 1 in light mode and 6.10 to 1 in dark mode | Same browser layout |

## Verification by workflow

| Feature | Local SQL-backed build and tests | Hosted checks |
| --- | --- | --- |
| `/` map, search, list, layers, freshness and location | Passed for search, water and shade eligibility, waste severity, cleanup layer, empty results, manual pin, denied GPS, map drawer, Escape and focus return | Passed for public stations and real tiles. Passed for a station status change reaching an already-open guest map without reload. The test did not distinguish Realtime from polling. |
| `/trip` and `/api/route` | Passed for Walk and Road, rider mode, 16 and 25 vertices at three zooms, A and B drags, resulting proximity changes and 422 recovery. Drag tests used intercepted route responses. | Passed for labelled sample and missing-key fallback. Blocked for live directions without `ORS_API_KEY` |
| `/safety`, hydration and `/api/weather` | Passed for simulated weather failure, emergency link and reminder actions | Passed for live hourly and daily weather, model age and safety page |
| `/login`, `/signup`, gates and logout | Passed for isolated sessions, role gates and private data clearing. Signup is invitation information under V3. | Passed for citizen, operator and admin login and redirect, guest browsing, denied access and logout |
| `/reports/new`, `/reports/[id]` and `/my-activity` | Passed for landmark, simulated GPS, manual input, drag, renewed confirmation, exact stored coordinates, activity, history, signed photo access and privacy | Passed for public-place validation on mobile, role screens and core API submission, duplicate retry, single record, private pending and rejected reports, verification and rounded public coordinates. Blocked for hosted history and photo attachment |
| Citizen tools | Passed for profile, hydration preference and cooling shelter request | Blocked for settings and relief requests |
| `/cleanups` and `/cleanups/[id]` | Passed for discovery, capacity, join, withdrawal, last slot, tasks, roster, cancellation and resolution. Nearby relief limit and distance passed the domain suite. | Passed for event browsing and the API creation, participation, cancellation, completion and linked report resolution flow. Blocked for tasks and two-citizen race. Passed for roster viewing and refresh |
| `/operator` | Passed for assignment, status, stale version protection, operating hours and occupancy | Passed for confirmation and out-of-assignment denial. Passed for HTTP 409/PT409 on stale replay. Blocked for hours and occupancy |
| `/admin` reports, events, analytics and planning | Passed for moderation, event actions, roster, station registration, operator assignment, partner editing, request review, coverage, placement, CSV and 3D alternatives | Passed for core data, review queue, CSV export, coverage, placement, 3D and mobile alternative. Blocked for writing station details, assignments, partners and requests |
| Operator and admin stock | Passed for configuration, usage, movement ledger, shortage calculation, request, approval and receipt | Blocked for writes. Inventory read returned zero rows |
| Connectivity, accessibility and responsive behavior | Passed for failed tiles and retry, offline status, missing weather, keyboard focus, reduced motion and unavailable WebGL | Passed for 192 route, role, viewport and theme combinations with no horizontal overflow. Mobile role actions and logout passed for all three roles. The first mobile operator redirect timed out and the isolated rerun passed. |

The matrix used 1440 × 960 and 390 × 844 in light and dark mode across 12 pages for guest, citizen, operator and admin. The matrix checks page loading, route gates and document width. It does not establish that every button works for every role. Hosted writes in the report and event journeys were exercised through the API. Local browser writes used the real SQL migrations with PGlite and an emulated Auth, Realtime, Storage and REST transport. Separate PostgreSQL sessions verified one winner and a PT409 response in the last-slot race. No second authorized hosted citizen was supplied. Physical GPS, screen readers, other browser engines, every hover and disabled state, and all invalid form combinations were not run.

## Hosted prerequisites

The demo returned `404/PGRST205` on `report_status_history`, `relief_requests`, `relief_partners`, `station_operations`, `cleanup_tasks` and `citizen_settings`. Contract checks returned `404/PGRST202` for `assign_operator`, `save_station_details`, `save_station_occupancy`, `submit_relief_request`, `configure_inventory`, `manage_cleanup_task`, `record_usage`, `manage_restock` and `attach_evidence`. The expected signatures are not exposed by this PostgREST schema cache. Migration history itself was not inspected on the server. The owner should review migrations 012–016 and schema cache status before authorizing any changes.

Two labelled demo reports and two linked test events were created during the hosted API journey. The reports ended resolved and rejected. The events ended cancelled and completed. Station testing restored its original operating status, with new confirmation timestamps and versions. No credentials, screenshots or local account files are included in Git.

## Commands

Run from the integration worktree with the existing untracked environment configuration.

```powershell
npm.cmd run lint
npm.cmd run typecheck
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/*.test.mjs
$env:HEATGRID_PGLITE_MODULE = Join-Path (Split-Path -Parent (Get-Location).Path) 'database-verification/node_modules/@electric-sql/pglite/dist/index.js'
node tests/database/verify.mjs
$env:HEATGRID_TEST_PSQL = 'C:/Program Files/PostgreSQL/19/bin/psql.exe'
$env:HEATGRID_TEST_PG_PORT = '55483'
node tests/database/cleanup-race.mjs
npm.cmd run build
git diff --check
```

Lint, type checking, 25 Node tests, nine SQL suites, the PostgreSQL race and production build passed. The race used an isolated local test cluster on port 55483 which was stopped afterwards.

The following local QA harnesses are outside the repository. They were adjusted between runs for targeted checks. The baseline harness targets the pre-redesign server. The hosted harnesses use an authorized password held in the test process environment. Rerunning the hosted journey creates demo records.

```powershell
node --env-file=.env.local ../recheck-heatgrid-expanded-browser.mjs
node --env-file=.env.local ../street-tests.mjs
node --env-file=.env.local ../integration-verification/before.mjs
node --env-file=.env.local ../integration-verification/hosted-role-check.mjs
node --env-file=.env.local ../integration-verification/schema.mjs
node --env-file=.env.local ../integration-verification/hosted-app-roles.mjs
node --env-file=.env.local ../integration-verification/hosted-city-journey.mjs
node --env-file=.env.local ../integration-verification/views.mjs
node --env-file=.env.local ../integration-verification/matrix.mjs
node --env-file=.env.local ../integration-verification/mobile-roles.mjs
```

Start the built app with `npm.cmd run start -- --hostname 127.0.0.1 --port 3025`. For development use `npm.cmd run dev -- --hostname 127.0.0.1 --port 3026`.
