<div align="center">

<img src="public/brand/karachi-emblem.png" alt="HeatGrid Karachi emblem" width="96" />

# HeatGrid Karachi

**Find water. Report waste. Organize community action.**

A Karachi-focused platform connecting heat relief, private waste reporting, volunteer cleanups and station operations.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Open_App-2563EB?style=for-the-badge&logo=vercel&logoColor=white)](https://heatgrid-karachi.vercel.app/)
[![Showcase](https://img.shields.io/badge/Showcase-Explore-0F766E?style=for-the-badge&logo=threedotjs&logoColor=white)](https://heatgrid-karachi.vercel.app/showcase)
[![Video Demo](https://img.shields.io/badge/Video_Demo-Watch_on_YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/83hU0b3sxoI)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_Storage-3ECF8E?logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-RLS-4169E1?logo=postgresql&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-3D-000000?logo=threedotjs&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3-88CE02?logo=gsap&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-Deployed-000000?logo=vercel&logoColor=white)

**Solo hackathon project by Muhammad Waqas**

</div>

## Overview

HeatGrid Karachi brings three connected journeys into one application.

1. Find nearby drinking water, shade and cooling points.
2. Report a public cleanliness issue while keeping the reporter's exact pin and evidence private.
3. Turn a verified report into a cleanup with volunteers, capacity checks and resolution tracking.

Citizens use a shared city map and personal activity workspace. Camp operators can confirm status and resources across stations after migration 018. They manage stock only at their assigned station. Administrators moderate reports, organize cleanups and coordinate resources.

The deployed application connects to Supabase. Its stations, planning inputs and demonstration records are simulated and labelled for evaluation.

## Problem statement

People in Karachi need reliable information about nearby drinking water and shade, including whether a location is open and how recently its availability was checked. Residents also need a practical way to report waste, track progress and participate in local cleanups. Operators and organizers need shared tools for maintaining supplies and coordinating action.

HeatGrid addresses these information and coordination gaps through a city map, private reporting and connected operational workflows.

## Screenshots

Actual screenshots captured from the deployed application. Dashboard captures use authorized demo accounts after login.

### City overview · dark theme

![Karachi map with resource layers, weather, station freshness and directory](docs/screenshots/city-map-dark.png)

### Trip planner · light theme

![Trip planner with selected location, map pins and nearby-water search](docs/screenshots/trip-planner-light.png)

### City operations · administrator

![Administrator dashboard with city metrics and station directory](docs/screenshots/admin-dashboard-dark.png)

<details>
<summary><strong>More screens — operator, reporting, mobile cleanups and fullscreen showcase</strong></summary>

### Assigned station and supplies

![Operator dashboard with assigned station and supply controls](docs/screenshots/operator-dashboard-light.png)

### Citizen reporting

![Report form with map selection and private-location inputs](docs/screenshots/report-form-light.png)

### Mobile cleanup discovery

<img src="docs/screenshots/cleanups-mobile-light.png" alt="Cleanup events on a mobile screen" width="320" />

### Interactive showcase

![Fullscreen HeatGrid project showcase](docs/screenshots/showcase-dark.png)

</details>

## Features

### Heat relief and trip planning

- Interactive Karachi map, initially focused on Karachi East, with water, shade, waste and cleanup layers.
- Search by station or area, opt-in GPS, manual locations and linked map/list views.
- Station opening status, resource availability and freshness indicators.
- **Find nearby water** ranks three water records around a selected trip location.
- Start and destination pins, walking and road profiles, rider mode and route-side water stops.
- Current weather, humidity, feels-like temperature and calculated shaded heat index.
- Hourly/daily forecasts, heat-safety guidance and browser hydration reminders.
- Realtime refresh with polling fallback and labelled stale or failed-provider states.

### Clean City reporting

- Category, severity, description and public-place confirmation.
- GPS, map taps, draggable pins and supported manual coordinates.
- Private pending reports and personal status tracking.
- Administrator verification/rejection and sanitized public map pins.
- Private photo evidence with expiring access links.
- Duplicate-safe retries and report status history.

### Community action

- Cleanup creation from verified reports.
- Published dates, venues, capacity and available places.
- Joining, withdrawal and concurrent final-slot protection.
- Authorized volunteer rosters and crew tasks.
- Cancellation, completion summaries and atomic resolution of linked reports.
- Up to three eligible water or shade points within 1 km of the venue.

### Citizen, operator and administrator workspaces

| Workspace | Supported actions |
| --- | --- |
| Citizen | Own reports, cleanup memberships, private history, hydration preferences and relief requests. |
| Operator | Assigned-station confirmations, operating hours, occupancy, water/ORS consumption, restock requests and receipt. |
| Administrator | Report moderation, cleanup management, station details, operator assignment, partner directory and relief-request review. |
| Supply operations | Inventory configuration, movement history, usage-based shortage estimates, restock suggestions and approval. |
| Planning | Resource coverage, simulated demand inputs, candidate placement rankings, aggregate CSV and optional 3D visualization. |

The interface supports mobile/desktop layouts, light/dark themes, reduced motion, loading states, empty records and actionable errors.

## How the core workflow connects

```mermaid
flowchart LR
    A[Citizen reports a public issue] --> B[Private pending report]
    B --> C{Admin review}
    C -->|Reject| D[Private rejected report]
    C -->|Verify| E[Sanitized public marker]
    E --> F[Admin schedules cleanup]
    F --> G[Citizens join or withdraw]
    G --> H[Admin completes cleanup]
    H --> I[Linked report resolved]
```

Station availability, nearby relief and weather support discovery and cleanup preparation throughout the application.

## Architecture

```mermaid
flowchart TD
    U[Guest / Citizen / Operator / Admin] --> UI[Next.js and React interface]
    UI --> MAP[Leaflet map and dashboard views]
    UI --> HOOKS[Session, relief and city hooks]
    HOOKS --> ADAPTERS[Typed adapters and domain functions]
    ADAPTERS --> AUTH[Supabase Auth]
    ADAPTERS --> RPC[PostgreSQL RPCs and RLS]
    ADAPTERS --> STORAGE[Private Supabase Storage]
    RPC --> DB[(Profiles, stations, reports, events and supplies)]
    DB --> SYNC[Realtime signals / polling fallback]
    SYNC --> HOOKS
    UI --> API[Next.js HTTP handlers]
    API --> WEATHER[Open-Meteo]
    API --> ROUTING[OpenRouteService when configured]
```

- Shared contracts live in `lib/types`, `lib/database.types.ts` and `lib/rpc.ts`.
- `useSession`, `useReliefData` and `useCityData` connect the UI to live data.
- Reusable domain functions handle freshness, eligibility, proximity, inventory and coverage.
- Database RPCs enforce permissions, version checks, retry safety and transactional updates.
- Evidence uses private Storage and authorized signed URLs.
- Provider handlers keep the routing key server-side.

### Database areas

| Area | Tables |
| --- | --- |
| Relief and supply | `profiles`, `stations`, `inventory`, `movements`, `restocks`, `zones` |
| Reporting | `waste_reports`, `report_evidence`, `report_status_history` |
| Community | `cleanup_events`, `cleanup_participants`, `cleanup_tasks` |
| Supporting operations | `citizen_settings`, `relief_requests`, `relief_partners`, `station_operations` |

## Technology stack

| Layer | Technologies |
| --- | --- |
| Application | Next.js 16, React 19, TypeScript 5.9 |
| Interface | Tailwind CSS 4, reusable CSS components, Lucide icons |
| Mapping | Leaflet, OpenStreetMap |
| Motion and 3D | GSAP, Three.js |
| Backend | Supabase Auth, PostgreSQL, Row Level Security, Realtime and private Storage |
| External providers | Open-Meteo and optional OpenRouteService |
| Verification | Node test runner, SQL suites, PGlite and browser testing |
| Hosting | Vercel |

## Repository structure

```text
app/
  api/                 Weather and routing HTTP handlers
  admin/               City operations workspace
  operator/            Assigned-station workspace
  reports/             New report and report detail
  cleanups/            Event list and event detail
  my-activity/         Citizen activity
  trip/                Trip and nearby-water discovery
  safety/              Heat guidance
  login/               Sign-in flow
  signup/              Registration subject to Auth configuration
  showcase/            Fullscreen project presentation
components/            Maps, forms, dashboards and shared interface
hooks/                 Session, relief and city data hooks
lib/
  engine/              Reusable calculations and domain rules
  fixtures/            Labelled development examples
  types/               Shared application contracts
public/
  brand/               Project branding
  showcase/            Complete interactive showcase and route links
supabase/
  migrations/          Additive database migrations
  seed.sql             Core simulated dataset
  seed-stock.sql       Simulated supply balances and history
  seed-demo.mjs        Additional reports and future cleanup events
tests/
  database/            SQL permissions and workflow suites
docs/
  screenshots/         Screens captured for this README
vercel.json            Next.js build and deployment configuration
```

## Run locally

### Requirements

- Node.js 24 and npm.
- A Supabase project for live accounts and persistent data.
- Network access for map tiles and weather.

### Install and configure

```bash
git clone https://github.com/muhammad-waqas99/heatgrid-karachi.git
cd heatgrid-karachi
npm ci
```

Copy `.env.example` to `.env.local` and configure the public project connection.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
ORS_API_KEY=
```

The Supabase publishable key is intended for the browser. Access is enforced by database policies. Keep service-role keys, account passwords and other secrets out of client code and Git.

`ORS_API_KEY` is optional and server-only. Nearby-water search works without it. Live street routing requires it.

### Database setup

Follow the [Supabase setup guide](supabase/README.md). For a fresh project, apply migrations `001`–`009`, followed by `011`–`016`. On an existing project, inspect installed objects and migration history before applying missing files.

Create the authorized demo accounts through Supabase Auth, assign the required profiles and run the appropriate simulated-data seed. The setup guide includes the exact process and additional showcase seed command. Account passwords are never included in the repository.

### Start the application

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000).

For a production build served locally,

```bash
npm run build
npm run start -- --hostname 127.0.0.1 --port 3025
```

Open [127.0.0.1:3025](http://127.0.0.1:3025/).

With no Supabase configuration, the application provides a labelled fixture preview. Configured deployments use live sessions and database reads. Failed live requests display their errors or labelled last-known state.

## Main routes

| Route | Purpose |
| --- | --- |
| `/` | City map, filters, weather and relief directory |
| `/trip` | Location selection, nearby water and route planning |
| `/reports/new` | Citizen report submission |
| `/reports/[id]` | Public or authorized private report detail |
| `/my-activity` | Citizen reports, memberships and preferences |
| `/cleanups` | Published cleanup discovery |
| `/cleanups/[id]` | Event details, participation and nearby relief |
| `/operator` | Assigned-station and supply operations |
| `/admin` | City operations and administration |
| `/safety` | Heat guidance |
| `/login`, `/signup` | Account flows governed by Auth configuration |
| `/showcase` | Fullscreen introduction with Exit navigation |
| `/api/weather`, `/api/route` | Provider integrations |

Protected workspaces require the appropriate signed-in role.

## Verification

```bash
npm run lint
npm run typecheck
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/*.test.mjs
npm run build
```

The Node suite passed 25 tests during verification. Database checks cover role restrictions, private reads, transitions, retries, stock consistency and cleanup capacity. The database setup guide documents the separate SQL runner and native PostgreSQL race test.

Hosted checks included 13 routes, mobile home/trip layouts, nearby-water search and separate guest, citizen, operator and administrator sessions. A two-citizen hosted race produced one successful reservation and one conflict for the final place. Inventory and evidence privacy were also exercised against the demo backend.

See [the detailed QA report](HEATGRID-DASHBOARD-QA.md) for the verification history and its boundaries. Browser QA harnesses used during development are local artifacts, and a passing build alone does not establish that every action has been tested.

## Deploy on Vercel

1. Import this GitHub repository and select the intended branch, normally `main`.
2. Keep the project Root Directory at the repository root containing `package.json`.
3. Add the two public Supabase environment variables for the appropriate deployment environment.
4. Add the optional server-side routing key when available.
5. Deploy and verify the home, login, trip, cleanup and showcase routes.

The committed `vercel.json` selects Next.js, `npm ci`, `npm run build` and the `.next` output. Deploying only `public/` serves static assets and leaves application routes unavailable. Rebuild after changing environment variables.

## Demo and limitations

- The dataset includes 12 simulated stations and 24 simulated planning zones. An additional seed creates eight labelled reports and four future cleanup events.
- Availability ages naturally. Confirm the assigned demo station through the operator workspace shortly before presenting it.
- Without a routing key, use **Load sample trip** and retain its sample label.
- Distances and route offsets are straight-line estimates. Street access and actual detours require validation.
- Heat messages are calculated from provider data. An official heatwave advisory feed is not connected.
- Coverage and placement rankings use simulated inputs.
- Browser hydration reminders do not imply background push support.
- Unrestricted public onboarding, arbitrary-address geocoding and external government integrations remain future work.
- This is a hackathon prototype. No measured public-health impact or independent production security audit is claimed.

## Hackathon context

**Participant — Muhammad Waqas**

**Participation — Solo**

**Focus — Civic technology, heat relief and community coordination in Karachi**

HeatGrid Karachi was developed as a solo hackathon project spanning product direction, interface design, frontend/backend integration, database workflows, verification and demonstration.

The scope prioritizes three connected journeys that can be demonstrated end to end. Supporting inventory, coverage and presentation tools make the prototype useful for discussing how a local pilot could operate.

Future work includes field-verified station data, partner validation, live route testing, official advisory integration and evaluation with real users.

## Credits and attribution

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- The Karachi East boundary comes from [OpenStreetMap relation 16350242](https://www.openstreetmap.org/relation/16350242), through the [Understand Karachi dataset](https://github.com/huzaifaasim017/understandkarachi/blob/main/public/data/README.md). Boundary data is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Weather data is provided by [Open-Meteo](https://open-meteo.com/).
- Live route integration uses [OpenRouteService](https://openrouteservice.org/). Recorded route samples retain their in-app provider attribution.
- The bundled showcase retains its original library notices.
- Third-party libraries and data remain subject to their respective licenses. No project-wide open-source license has been added.
