# heatgrid-karachi
An intelligent urban heat-relief platform for Karachi, connecting water stations, cooling points, garbage reporting, and community-driven cleanups.

## Local development

Use Node.js 24 and npm. From the repository root, run `npm ci` and `npm run dev`, then open [the local app](http://localhost:3000). The app uses labelled demo fixtures when Supabase environment settings are absent. The Karachi basemap uses OpenStreetMap tiles and requires network access.

Run `npm run lint`, `npm run typecheck` and `npm run build` to verify a checkout. Use `npm start` to serve the production build.

## Foundation and integration

The twelve screens live in `app/`. Shared navigation, the page layout and the Leaflet map live in `components/`. Theme tokens follow the device’s light or dark preference. The approved emblem lives in `public/brand/`.

The frontend uses the shared V3 development fixtures for simulated stations, weather, reports and events. Run `node --test tests/contracts.test.mjs` to check them. Preview changes stay in memory until refresh. The account page opens sample workspaces. Configured deployments use password sign-in and the backend’s RLS policies and checked RPCs. The workspace menu includes logout. Public signup is disabled for the V3 pilot.

For a demo, open Report, enter the citizen preview and submit a sample with a public landmark. Use the profile menu to open the admin preview, verify the report and schedule a cleanup. Return to the citizen preview to join a future event. To rehearse completion, schedule an event for the next minute. After it starts, enter a completion note and check that the linked report is resolved. The operator preview controls Saddar Relief Camp.

Trip planning supports manual points, opt-in device location and a separate synthetic route. The weather example uses the architecture's 35°C and 50% humidity scenario. Sample availability ages advance while the app is open.

## Karachi East map

The map opens in Karachi East. Discovery, reporting, manual trip points and linked cleanups use the V3 Karachi prototype bounds. The named Saddar route remains available as a labelled sample.

`components/karachiEast.json` contains the exterior ring of [OpenStreetMap relation 16350242](https://www.openstreetmap.org/relation/16350242), converted to Leaflet latitude and longitude pairs from the [Understand Karachi district dataset](https://github.com/huzaifaasim017/understandkarachi/blob/main/public/data/README.md). Boundary data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Backend integration

Apply the backend-owner setup in [Supabase setup](supabase/README.md) on the authorized project. The session and city hooks read public and role-scoped data separately. Report, cleanup, and station writes go through the versioned backend RPCs. See the [Architecture V3 checklist](HEATGRID-STATUS.md) for verification and dependencies.

Copy `.env.example` to an untracked `.env.local` when connecting services. The two `NEXT_PUBLIC_SUPABASE_*` settings are the project URL and publishable key. Set both values before building. Live routing awaits the backend route handler. Keep `ORS_API_KEY` server-side when the handler is available.

## Vercel deployment

The repository includes `vercel.json` to select Next.js, run `npm ci` and `npm run build`, and deploy the `.next` output. Set the Vercel project Root Directory to the repository root, where `package.json` lives. Deploying only `public/` serves static showcase files and returns 404 for application routes.

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the deployment environment before building. Keep `ORS_API_KEY` server-side when live directions are enabled. Never deploy account passwords or service-role keys. After changing project settings or environment values, create a new deployment and verify `/`, `/trip`, `/login`, `/cleanups` and `/showcase` on its public URL.
