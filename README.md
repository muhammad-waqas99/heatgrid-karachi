# heatgrid-karachi
An intelligent urban heat-relief platform for Karachi, connecting water stations, cooling points, garbage reporting, and community-driven cleanups.

## Local development

Use Node.js 24 and npm. From the repository root, run `npm ci` and `npm run dev`, then open [the local app](http://localhost:3000). The foundation runs without credentials. The Karachi basemap uses OpenStreetMap tiles and requires network access.

Run `npm run lint`, `npm run typecheck` and `npm run build` to verify a checkout. Use `npm start` to serve the production build.

## Foundation and integration

The eleven screens live in `app/`. Shared navigation, the page layout and the Leaflet map live in `components/`. Theme tokens follow the device’s light or dark preference. The approved emblem lives in `public/brand/`.

The screens currently expose navigation and a base map. Station listings, account actions, report workflows and cleanup participation await backend integration.

Agent 2 owns `lib/`, `hooks/`, `app/api/`, `supabase/` and domain tests as those files are introduced. Publish the V3 types, sanitized public projections and session/data hook signatures before wiring UI. Enforce roles and checked writes in Supabase. Use the V3 migration order and one shared demo project.

Copy `.env.example` to an untracked `.env.local` when connecting services. The two `NEXT_PUBLIC_SUPABASE_*` settings are the project URL and publishable key. Keep `ORS_API_KEY` server-side for the route handler.
