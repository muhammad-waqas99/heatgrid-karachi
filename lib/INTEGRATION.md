# HeatGrid Karachi V3 contracts

## Phase 1 checkpoint

Import browser-facing types and allowed values from `@/lib/types`. Use the interfaces in `@/hooks/useSession`, `@/hooks/useReliefData` and `@/hooks/useCityData` to type frontend adapters. The runtime session, relief and city hooks are available, with station confirmation, report submission and review, cleanup workflows, and the weather HTTP handler. See [database and Auth setup](../supabase/README.md).

For UI development, call `createDevelopmentFixtures(new Date())` from `@/lib/fixtures/development` once per preview session. Pass `city.publicLayers` to the map, `city.citizenActivity` to the citizen preview, and `operator` or `admin` to the corresponding previews. Render `developmentFixtureLabel` alongside preview data. Preview profiles and UUIDs are synthetic. Use `developmentSampleTrip` only for its named preset and fixed pins.

| UI surface | Contract |
| --- | --- |
| Map, list, station detail | `PublicStation`, `CityLayers`, `UseCityData` |
| Weather strip and trip | `WeatherSnapshot`, `RouteRequest`, `RouteResponse` |
| Login and role-gated navigation | `UseSession`, `SessionState`, `roleHomePaths` |
| Report form, detail and My Activity | `SubmitReportRequest`, `PublicWasteReport`, `PrivateWasteReport`, `CitizenActivity` |
| Community list, details and participation | `PublicCleanupEvent`, `CleanupDetail`, `SetParticipationRequest` |
| Operator assigned station | `OperatorSnapshot`, `ConfirmStationRequest` |
| Admin moderation and cleanup tools | `AdminCommunitySnapshot`, `ReviewReportRequest`, `CreateCleanupRequest`, `ManageCleanupRequest` |

## Phase 3 Heat Relief wiring

In a client component, import `useReliefData` from `@/hooks/useReliefData`. It provides the public station list, weather, sync state, and an operator confirmation action. For single-station reads and operator setup, import `getStation` and `getAssignedStation` from `@/lib/relief`.

```tsx
const { relief, weather, sync, nowMs, suggestionsAvailable, refresh, confirmStation } = useReliefData();
const stations = relief.data?.stations ?? [];
const nearby = origin ? getNearbyRelief(stations, origin, sync.lastSyncedAt, nowMs) : [];
```

Import `getNearbyRelief` from `@/lib/engine/geo` and `getStationFreshness` or `getEligibleResources` from `@/lib/engine/freshness`. Use `stations` for the map and fallback list, with freshness calculated from each station's `checkedAt`. Use `nearby` for automatic recommendations and `eligibleFor` to filter water or shade. Pass a manually picked or user-authorized origin as `{ lat, lng }`. The nearby list uses straight-line distance. The map and list can retain last-known rows while `suggestionsAvailable` is false.

Default to the assigned station. Operators may confirm status and resources at any station after migration 018. Migration 019 allows operators to edit existing station details across the city. Inventory and occupancy remain assignment-scoped. Confirm with `stationId`, `expectedVersion`, `status`, and all five resource flags, including explicit `null` for unknown. Handle `Result` before showing success. The hook refetches stations on success or conflict. On conflict, reload the form's operator snapshot before retrying. Use `sync.connection === "offline"` to disable writes and `sync.lastSyncedAt` to display the last successful refresh.

Read weather from the same hook or `GET /api/weather`. Show `isStale` and the age when supplied. Credit Open-Meteo and label `band` as a calculated shaded index. The handler caches the last successful reading per server instance for 600 seconds and can return it as stale during provider errors. A cold instance returns a structured error if the provider is unavailable. Use the labelled development weather only in an explicit preview.

## Phase 4 Clean City wiring

- Submit with `submitReport` from `@/lib/city` as a signed-in citizen. Build the request with the choices from `reportCategories` and `reportSeverities`. Allocate a UUID once for each submission and keep the same UUID and input when retrying. A matching retry returns the current own report. A changed payload with the same UUID returns a 409, so use a new UUID only for a new report.
- Require the citizen to confirm that the pin is in a public place before calling `submitReport`. The backend enforces the V3 Karachi bounds and a valid optional station link. During review, the admin confirms the public location and checks for duplicates and sensitive details. Land-use verification is manual in this demo.
- Use `useCityData({ includeOwnActivity: true })` for citizen tracking. The hook returns `ownActivity: null` outside the signed-in citizen scope. Use `getPrivateReport(id)` for owner or admin details and `getPublicReport(id)` for the public version. Guests see only approved status, category, severity, dates and the pin rounded to three decimal places.
- Use `getCommunity("pending")` for the admin moderation queue. Call `reviewReport({ id, expectedVersion, action })`. On 409, refetch the queue or the report before retrying. Rejection stays private.
- `useCityData` refetches public data after a public Broadcast invalidation. The message carries no report data. The hook also refetches on focus, connectivity recovery and a 15-second visible polling interval. Private activity is read under the signed-in account and is discarded when the identity changes.
- Evidence uploads are disabled. Use text-only reporting and keep report descriptions and exact locations in private views.

## Phase 5 Community Action wiring

- For the published list, call `getCleanups()` or render `useCityData().publicLayers.data?.cleanups`. The default list is scheduled cleanups. Pass a status to `getCleanups` for completed or cancelled events. For details, call `getCleanup(id)` from `@/lib/city`. Use the returned `event` and `nearbyRelief`. If the relief read is unavailable or no station qualifies, the event still opens and the list is empty. Render “No confirmed nearby point” and retain the general weather caveat.
- To live-update the shortlist while keeping the detail open, combine the current public event with the latest station snapshot via `getCleanupRelief(stations, event, sync.lastSyncedAt, nowMs)` from `@/lib/engine/cleanupRelief`. It reuses Heat Relief eligibility and returns at most three points within 1 km, ordered by straight-line distance.
- Admins create from a verified report with `createCleanup`. Keep the request UUID and form values for retries. Send the report's current version and ISO dates with a time-zone offset. Choose a public venue and use a public-safe title, meeting point and completion summary.
- Signed-in citizens call `setParticipation({ eventId, action })`. Use the acknowledged `state` and `joinedCount`. Changes are allowed before the start while scheduled. A 409 means refetch the event or activity before retrying. The My Activity hook keeps membership scoped to the current user. The public DTO carries the aggregate count and omits roster details.
- Admins use `manageCleanup({ id, expectedVersion, action })`, with a summary for completion. Cancellation restores the linked report to verified. Completion becomes available at the start and resolves the linked report in the same transaction. Call `getCleanupRoster(id)` only in the admin workspace.

## Data and visibility

- Keep public and private reads separate. Public reports contain category, severity, approved status, dates and a rounded pin. Raw descriptions, exact pins, IDs of individuals, membership state, rosters and evidence stay in authorized views. Public cleanup records include the aggregate joined count and any public-safe completion summary. Treat returned text as plain text.
- The default map waste filter uses `verified` and `scheduled`. Pass `reportStatuses: ["resolved"]` for resolved items or `reportId` to resolve a public detail link across approved states. Published cleanup lists default to scheduled events. Filter statuses explicitly for other views. Read station rows separately and compose them with `get_city_layers` in `useCityData`.
- `useCityData` also exposes the relief, weather and sync states from `useReliefData`. `ownActivity` is opt-in and applies to signed-in citizens. Clear all private state and subscriptions on logout or identity change. Public reads remain available as a guest. A missing profile grants no account actions. Rider changes the UI mode. Volunteer participation is event-scoped.
- Use Supabase password sign-in for the pre-created accounts. The server resolves roles and assignments from the authenticated user's profile. Display the operator's assigned station, while Postgres will enforce the write scope. There is no sign-up flow in the demo.
- Store and transport ISO timestamps. Display dates in `Asia/Karachi`. Object coordinates use `lat` and `lng`. Route pins and GeoJSON use `[lng, lat]`. Leaflet positions use `[lat, lng]`.
- Keep station status, resource flags, and freshness separate. Freshness is confirmed below 120 minutes, aging from 120 to below 240, stale from 240, and unconfirmed for missing or future timestamps. Suggestions require `status === "open"`, confirmed freshness, and `water === true` for water or `shade === true || cooling === true` for shade. Suppress automatic suggestions after two minutes without successful sync. Cleanup details use the three nearest eligible points within 1 km and show straight-line distance, age, and source. An empty shortlist means “No confirmed nearby point”.
- Realtime signals a refresh of authorized reads. Keep the successful data visible during temporary failures and show `lastSyncedAt`. The planned hook refreshes on reconnect and focus, coalesces change events over 250 ms, and polls every 15 seconds when disconnected or every minute when connected. Do not expose private rows through public events.
- Weather is shared city context. Show the shaded heat index separately from provider feels-like. Hide its band with missing or over-30-minute-old model data. The route handler supports walk and a driving-car road estimate. Both retain the V3 endpoints `GET /api/weather` and `POST /api/route`.

## Requests and errors

Frontend fields use camelCase. The SQL row models in `database.types.ts` and RPC arguments in `rpc.ts` preserve V3 snake_case names. `get_city_layers` returns sanitized JSON with the camelCase fields from `CityLayers`. Other RPCs return the snake_case shapes in `RpcContracts`, which adapters map to frontend DTOs. Supabase derives actors and timestamps. Use client UUIDs for submit/create requests and usage actions. Preserve IDs and payloads on retry. Submit a newly read version after a concurrency conflict.

The HTTP error body is `{ error: { code, message } }`. Query and mutation adapters return the discriminated `Result<T>`; their error includes a matching `status`. Use 401 to prompt sign-in, 403 to show access denied, and 409 to request refreshed state. Preserve input for retry on a temporary failure. Send display-safe messages and keep provider or SQL diagnostics internal.

Citizens confirm the pin is a public place before submitting. The RPC shape follows V3 page 8, so the confirmation stays in the form. Backend validation will enforce demo bounds, finite coordinates and known station references, and admin verification checks sensitivity and duplicates before publishing rounded coordinates. Description limit is 500 characters and cleanup title limit is 100. Evidence, live routing, stock/restock, and planning contracts are available for integration when enabled.

## Handoff

From the clean frontend checkout, cherry-pick the Phase 1 commit supplied in the handoff. Import the contracts, replace temporary UI fixture shapes as needed, then run `npm run lint`, `npm run typecheck`, and `npm run build`. Run the contract fixture checks from either checkout with `node --test tests/contracts.test.mjs`.

The backend worktree started at shared foundation `7cf1872`. Architecture V3 pages 1–17 govern, and the appendix supplies the retained station/stock schema, API and freshness rules. The plan and status tracker outside this checkout describe the historical rollout. See the [database verification instructions](../supabase/README.md#verification) for the Phase 2 checks.
