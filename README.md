# heatgrid-karachi
An intelligent urban heat-relief platform for Karachi, connecting water stations, cooling points, garbage reporting, and community-driven cleanups.

## Local development

Use Node.js 24 and npm. From the repository root, run `npm ci` and `npm run dev`, then open [the local app](http://localhost:3000). The foundation runs without credentials. The Karachi basemap uses OpenStreetMap tiles and requires network access.

Run `npm run lint`, `npm run typecheck` and `npm run build` to verify a checkout. Use `npm start` to serve the production build.

## Foundation and integration

The eleven screens live in `app/`. Shared navigation, the page layout and the Leaflet map live in `components/`. Theme tokens follow the device’s light or dark preference. The approved emblem lives in `public/brand/`.

The frontend uses the shared V3 development fixtures for simulated stations, weather, reports and events. Run `node --test tests/contracts.test.mjs` to check them. Preview changes stay in memory until refresh. The account page opens sample workspaces. Authentication and server-enforced permissions require backend integration.

For a demo, open Report, enter the citizen preview and submit a sample with a public landmark. Use the profile menu to open the admin preview, verify the report and schedule a cleanup. Return to the citizen preview to join a future event. To rehearse completion, schedule an event for the next minute. After it starts, enter a completion note and check that the linked report is resolved. The operator preview controls Saddar Relief Camp.

Trip planning supports manual points, opt-in device location and a separate synthetic route. The weather example uses the architecture's 35°C and 50% humidity scenario. Sample availability ages advance while the app is open.

Agent 2 owns `lib/`, `hooks/`, `app/api/`, `supabase/` and domain tests as those files are introduced. Publish the V3 types, sanitized public projections and session/data hook signatures before wiring UI. Enforce roles and checked writes in Supabase. Use the V3 migration order and one shared demo project.

Copy `.env.example` to an untracked `.env.local` when connecting services. The two `NEXT_PUBLIC_SUPABASE_*` settings are the project URL and publishable key. Keep `ORS_API_KEY` server-side for the route handler.
