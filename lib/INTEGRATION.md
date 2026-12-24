# HeatGrid Karachi V3 contracts

## Phase 1 checkpoint

Import browser-facing types and allowed values from `@/lib/types`. Use the interfaces in `@/hooks/useSession`, `@/hooks/useReliefData` and `@/hooks/useCityData` to type frontend adapters. The runtime session hook and the public city-layer and station confirmation RPCs are available with the Phase 2 migrations. The relief and city data modules currently export hook signatures. See [database and Auth setup](../supabase/README.md).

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

## Data and visibility

- Keep public and private reads separate. Public reports contain category, severity, approved status, dates and a rounded pin. Raw descriptions, exact pins, IDs of individuals, membership state, rosters and evidence stay in authorized views. Public cleanup records include the aggregate joined count and any public-safe completion summary. Treat returned text as plain text.
- The default map waste filter uses `verified` and `scheduled`. Pass `reportStatuses: ["resolved"]` for resolved items or `reportId` to resolve a public detail link across approved states. Published cleanup lists default to scheduled events. Filter statuses explicitly for other views. Read station rows separately and compose them with `get_city_layers` in `useCityData`.
- `useCityData` also exposes the relief, weather and sync states from `useReliefData`. `ownActivity` is opt-in and applies to signed-in citizens. Clear all private state and subscriptions on logout or identity change. Public reads remain available as a guest. A missing profile grants no account actions. Rider changes the UI mode. Volunteer participation is event-scoped.
- Use Supabase password sign-in for the pre-created accounts. The server resolves roles and assignments from the authenticated user's profile. Display the operator's assigned station, while Postgres will enforce the write scope. There is no sign-up flow in the demo.
- Store and transport ISO timestamps. Display dates in `Asia/Karachi`. Object coordinates use `lat` and `lng`. Route pins and GeoJSON use `[lng, lat]`. Leaflet positions use `[lat, lng]`.
- Keep station status, resource flags, and freshness separate. Freshness is confirmed below 30 minutes, aging from 30 to below 60, stale from 60, and unconfirmed for missing or future timestamps. Suggestions require `status === "open"`, confirmed freshness, and `water === true` for water or `shade === true || cooling === true` for shade. Suppress automatic suggestions after two minutes without successful sync. Cleanup details use the three nearest eligible points within 1 km and show straight-line distance, age, and source. An empty shortlist means “No confirmed nearby point”.
- Realtime signals a refresh of authorized reads. Keep the successful data visible during temporary failures and show `lastSyncedAt`. The planned hook refreshes on reconnect and focus, coalesces change events over 250 ms, and polls every 15 seconds when disconnected or every minute when connected. Do not expose private rows through public events.
- Weather is shared city context. Show the shaded heat index separately from provider feels-like. Hide its band with missing or over-30-minute-old model data. The route handler supports walk and a driving-car road estimate. Both retain the V3 endpoints `GET /api/weather` and `POST /api/route`.

## Requests and errors

Frontend fields use camelCase. The SQL row models in `database.types.ts` and RPC arguments in `rpc.ts` preserve V3 snake_case names. `get_city_layers` returns sanitized JSON with the camelCase fields from `CityLayers`. Other RPCs return the snake_case shapes in `RpcContracts`, which adapters map to frontend DTOs. Supabase derives actors and timestamps. Use client UUIDs for submit/create requests and usage actions. Preserve IDs and payloads on retry. Submit a newly read version after a concurrency conflict.

The HTTP error body is `{ error: { code, message } }`. Query and mutation adapters return the discriminated `Result<T>`; their error includes a matching `status`. Use 401 to prompt sign-in, 403 to show access denied, and 409 to request refreshed state. Preserve input for retry on a temporary failure. Send display-safe messages and keep provider or SQL diagnostics internal.

Citizens confirm the pin is a public place before submitting. The RPC shape follows V3 page 8, so the confirmation stays in the form. Backend validation will enforce demo bounds, finite coordinates and known station references, and admin verification checks sensitivity and duplicates before publishing rounded coordinates. Description limit is 500 characters and cleanup title limit is 100. Evidence, live routing, stock/restock, and planning contracts are available for integration when enabled.

## Handoff

From the clean frontend checkout, cherry-pick the Phase 1 commit supplied in the handoff. Import the contracts, replace temporary UI fixture shapes as needed, then run `npm run lint`, `npm run typecheck`, and `npm run build`. Run the contract fixture checks from either checkout with `node --test tests/contracts.test.mjs`.

The backend worktree started at shared foundation `7cf1872`. Architecture V3 pages 1–17 govern, and the appendix supplies the retained station/stock schema, API and freshness rules. The plan and status tracker outside this checkout describe the historical rollout. See the [database verification instructions](../supabase/README.md#verification) for the Phase 2 checks.
