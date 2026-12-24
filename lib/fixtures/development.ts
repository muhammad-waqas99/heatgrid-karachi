import type { SessionState } from "../auth";
import type { CleanupEvent, PlanningZone, PrivateWasteReport } from "../database.types";
import type { AdminCommunitySnapshot, CitizenActivity, OperatorSnapshot } from "../queries";
import type {
  CityLayers,
  CleanupDetail,
  PublicCleanupEvent,
  PublicStation,
  PublicWasteReport,
  ReliefSnapshot,
  ReportCategory,
  ReportSeverity,
  ReportStatus,
  RouteRequest,
  RouteResponse,
  StationStatus,
  WeatherSnapshot,
} from "../types";

export const developmentFixtureLabel = "Simulated data · UI development only";

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

interface DevelopmentFixtures {
  label: typeof developmentFixtureLabel;
  relief: ReliefSnapshot;
  weather: WeatherSnapshot;
  city: { publicLayers: CityLayers; citizenActivity: CitizenActivity; cleanupDetail: CleanupDetail };
  admin: AdminCommunitySnapshot;
  operator: OperatorSnapshot;
  planningZones: readonly PlanningZone[];
  sessions: Record<"guest" | "citizen" | "operator" | "admin", SessionState>;
}

function fixtureId(value: number) {
  return `10000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
}

export function createDevelopmentFixtures(now: Date): DevelopmentFixtures {
  function timestamp(offsetMs = 0) {
    return new Date(now.getTime() + offsetMs).toISOString();
  }

  function station(
    id: number,
    name: string,
    area: string,
    lat: number,
    lng: number,
    ageMinutes: number | null,
    resources: Pick<PublicStation, "water" | "shade" | "cooling">,
    status: StationStatus = "open",
  ): PublicStation {
    return {
      id: fixtureId(id),
      name,
      kind: "demo_camp",
      area,
      address: `Simulated site in ${area}`,
      hours: "08:00–20:00 PKT",
      lat,
      lng,
      ...resources,
      ors: null,
      aid: null,
      status,
      source: "seed",
      checkedAt: ageMinutes === null ? null : timestamp(-ageMinutes * minuteMs),
      version: 1,
      isDemo: true,
    };
  }

  const waterAndShade = { water: true, shade: true, cooling: false };
  const waterOnly = { water: true, shade: false, cooling: false };
  const shadeOnly = { water: false, shade: true, cooling: false };
  const assignedStation = station(1, "Saddar Relief Camp", "Saddar", 24.862, 67.029, 4, waterAndShade);
  const stations = [
    assignedStation,
    station(2, "Mazar Gate Camp", "Jamshed Town", 24.874, 67.036, 8, waterOnly),
    station(3, "Hill Park Pavilion", "PECHS", 24.872, 67.072, 12, shadeOnly),
    station(4, "Empress Market Camp", "Saddar", 24.862, 67.031, 30, waterAndShade),
    station(5, "Burns Garden Pavilion", "Civil Lines", 24.849, 67.019, 17, shadeOnly),
    station(6, "Frere Hall Camp", "Civil Lines", 24.847, 67.033, 14, waterAndShade),
    station(7, "Numaish Camp", "M.A. Jinnah Road", 24.874, 67.024, 60, waterOnly),
    station(8, "Garden West Camp", "Garden", 24.884, 67.017, null, { water: null, shade: null, cooling: null }, "unconfirmed"),
    station(9, "Bahadurabad Centre", "Bahadurabad", 24.882, 67.066, 6, { water: true, shade: false, cooling: true }),
    station(10, "Kidney Hill Pavilion", "Kokan Society", 24.882, 67.083, 18, shadeOnly, "temporary"),
    station(11, "Tariq Road Camp", "PECHS", 24.868, 67.058, 2, waterOnly, "closed"),
    station(12, "Boat Basin Camp", "Clifton", 24.826, 67.021, 20, waterAndShade),
  ];

  const citizenId = fixtureId(901);
  const operatorId = fixtureId(902);
  const adminId = fixtureId(903);

  function report(
    id: number,
    category: ReportCategory,
    severity: ReportSeverity,
    status: ReportStatus,
    lat: number,
    lng: number,
    description: string,
    reporterId = citizenId,
  ): PrivateWasteReport {
    const projected = status === "verified" || status === "scheduled" || status === "resolved";
    return {
      id: fixtureId(id),
      reporterId,
      category,
      severity,
      status,
      lat,
      lng,
      publicLat: projected ? Number(lat.toFixed(3)) : null,
      publicLng: projected ? Number(lng.toFixed(3)) : null,
      description,
      stationId: null,
      version: status === "pending" ? 1 : 2,
      isDemo: true,
      createdAt: timestamp(-10 * dayMs),
      updatedAt: timestamp(-dayMs),
    };
  }

  const scheduledReport = report(102, "public_space_cleanliness", "medium", "scheduled", 24.8602, 67.0293, "Litter along the public market lane.");
  const resolvedReport = report(106, "public_space_cleanliness", "low", "resolved", 24.8152, 67.0284, "Litter on the public walkway.");
  const reports = [
    report(101, "garbage_accumulation", "low", "pending", 24.8883, 67.0314, "Discarded bags by the public park entrance."),
    scheduledReport,
    report(103, "water_station_hygiene", "low", "rejected", 24.8694, 67.0762, "Packaging in the public waiting area."),
    report(104, "blocked_drainage", "high", "verified", 24.8792, 67.0331, "Discarded waste beside a roadside drain.", fixtureId(904)),
    report(105, "illegal_dumping", "medium", "verified", 24.8614, 67.0552, "Debris along the pavement.", fixtureId(904)),
    resolvedReport,
  ];

  function publicReport(report: PrivateWasteReport): PublicWasteReport[] {
    const { id, category, severity, status, publicLat, publicLng, createdAt, updatedAt, isDemo } = report;
    if (status === "pending" || status === "rejected" || publicLat === null || publicLng === null) return [];
    return [{
      id, category, severity, status,
      lat: publicLat, lng: publicLng, createdAt, updatedAt, isDemo,
    }];
  }

  const cleanupEvents = [
    {
      id: fixtureId(201), reportId: scheduledReport.id, organizerId: adminId,
      title: "Saddar street cleanup", venue: "Public market entrance", lat: 24.860, lng: 67.029,
      startsAt: timestamp(2 * dayMs), endsAt: timestamp(2 * dayMs + 120 * minuteMs),
      capacity: 12, status: "scheduled", summary: null, version: 1, isDemo: true,
      createdAt: timestamp(-3 * dayMs), updatedAt: timestamp(-3 * dayMs),
    },
    {
      id: fixtureId(202), reportId: resolvedReport.id, organizerId: adminId,
      title: "Clifton walkway cleanup", venue: "Public promenade entrance", lat: 24.815, lng: 67.028,
      startsAt: timestamp(-3 * dayMs), endsAt: timestamp(-3 * dayMs + 120 * minuteMs),
      capacity: 18, status: "completed", summary: "The group collected litter along the public walkway.",
      version: 2, isDemo: true, createdAt: timestamp(-6 * dayMs), updatedAt: timestamp(-2 * dayMs),
    },
  ] satisfies CleanupEvent[];

  function publicCleanup(event: CleanupEvent, joinedCount: number): PublicCleanupEvent {
    const { id, reportId, title, venue, lat, lng, startsAt, endsAt, capacity, status, summary, isDemo } = event;
    return {
      id, reportId, title, venue, lat, lng, startsAt, endsAt, capacity, joinedCount, status, summary, isDemo,
    };
  }

  const scheduledCleanup = publicCleanup(cleanupEvents[0], 1);
  const completedCleanup = publicCleanup(cleanupEvents[1], 0);

  const planningZones = Array.from({ length: 24 }, (_, index): PlanningZone => {
    const centerLat = 24.854 + Math.floor(index / 6) * 0.0044966;
    const centerLng = 67.016 + (index % 6) * 0.004954;
    const eligible = index % 3 === 0;

    return {
      id: `demo-zone-${index + 1}`,
      centerLat,
      centerLng,
      pop: 45 + index,
      activity: 37 + index * 2,
      demand: 60 - index,
      siteName: eligible ? `Simulated candidate ${index + 1}` : null,
      siteLat: eligible ? centerLat : null,
      siteLng: eligible ? centerLng : null,
      eligible,
    };
  });

  return {
    label: developmentFixtureLabel,
    relief: { stations, asOf: timestamp() },
    weather: {
      tempC: 35,
      feelsC: 40,
      rhPct: 50,
      modelTime: timestamp(-5 * minuteMs),
      fetchedAt: timestamp(),
      ageMinutes: 5,
      heatIndexC: 40.6,
      band: "danger",
      source: "demo",
    },
    city: {
      publicLayers: { reports: reports.flatMap(publicReport), cleanups: [scheduledCleanup, completedCleanup] },
      citizenActivity: {
        reports: reports.filter(({ reporterId }) => reporterId === citizenId),
        memberships: [{
          eventId: scheduledCleanup.id,
          state: "joined",
          joinedAt: timestamp(-dayMs),
          updatedAt: timestamp(-dayMs),
          event: scheduledCleanup,
        }],
      },
      cleanupDetail: {
        event: scheduledCleanup,
        nearbyRelief: [{
          station: assignedStation,
          distanceM: 222.39,
          freshness: { state: "confirmed", ageMinutes: 4 },
          eligibleFor: ["water", "shade"],
        }],
      },
    },
    admin: { reports, cleanups: cleanupEvents },
    operator: { station: assignedStation },
    planningZones,
    sessions: {
      guest: { status: "guest" },
      citizen: { status: "authenticated", profile: { userId: citizenId, role: "citizen", stationId: null } },
      operator: { status: "authenticated", profile: { userId: operatorId, role: "operator", stationId: assignedStation.id } },
      admin: { status: "authenticated", profile: { userId: adminId, role: "admin", stationId: null } },
    },
  };
}

export const developmentSampleTrip = {
  name: "Saddar sample walk",
  request: { from: [67.025, 24.863], to: [67.031, 24.861], mode: "walk" },
  route: {
    geometry: {
      type: "LineString",
      coordinates: [
        [67.024909, 24.862961],
        [67.024942, 24.862898],
        [67.025036, 24.862714],
        [67.025632, 24.86157],
        [67.02568, 24.861482],
        [67.026692, 24.861938],
        [67.026833, 24.861667],
        [67.027036, 24.861279],
        [67.027176, 24.861012],
        [67.028231, 24.861598],
        [67.028893, 24.861958],
        [67.029096, 24.861598],
        [67.029101, 24.861517],
        [67.029929, 24.861919],
        [67.030396, 24.861037],
        [67.030884, 24.861235],
      ],
    },
    distanceM: 922.9,
    durationS: 738.4,
    profile: "foot-walking",
    source: "demo",
    attribution: "Saddar sample via OSRM · © OpenStreetMap contributors",
  },
} satisfies { name: string; request: RouteRequest; route: RouteResponse };

export const developmentSampleRoadTrip = {
  name: "Saddar sample drive",
  request: { from: [67.025, 24.863], to: [67.031, 24.861], mode: "road" },
  route: {
    geometry: {
      type: "LineString",
      coordinates: [
        [67.024909, 24.862961],
        [67.024812, 24.86315],
        [67.025074, 24.863315],
        [67.025214, 24.863403],
        [67.025582, 24.863611],
        [67.025729, 24.863668],
        [67.025851, 24.863538],
        [67.026577, 24.862154],
        [67.026631, 24.862044],
        [67.026692, 24.861938],
        [67.026833, 24.861667],
        [67.027036, 24.861279],
        [67.027176, 24.861012],
        [67.027343, 24.860708],
        [67.028455, 24.86125],
        [67.028536, 24.861294],
        [67.029096, 24.861598],
        [67.029835, 24.861995],
        [67.030743, 24.862484],
        [67.030796, 24.862414],
        [67.030871, 24.862314],
        [67.030956, 24.862151],
        [67.031245, 24.8616],
        [67.03134, 24.861421],
        [67.030884, 24.861235],
      ],
    },
    distanceM: 1078.2,
    durationS: 105.1,
    profile: "driving-car",
    source: "demo",
    attribution: "Saddar sample via OSRM · © OpenStreetMap contributors",
  },
} satisfies { name: string; request: RouteRequest; route: RouteResponse };
