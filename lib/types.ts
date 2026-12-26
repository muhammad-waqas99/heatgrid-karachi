export type Uuid = string;
export type Timestamp = string;
export type LngLat = readonly [longitude: number, latitude: number];

export interface Coordinates {
  lat: number;
  lng: number;
}

export const accountRoles = ["citizen", "operator", "admin"] as const;
export const stationStatuses = ["open", "closed", "temporary", "unconfirmed"] as const;
export const stationSources = ["seed", "operator"] as const;
export const freshnessStates = ["confirmed", "aging", "stale", "unconfirmed"] as const;
export const reportCategories = [
  "garbage_accumulation",
  "illegal_dumping",
  "blocked_drainage",
  "public_space_cleanliness",
  "water_station_hygiene",
] as const;
export const reportSeverities = ["low", "medium", "high"] as const;
export const publicReportStatuses = ["verified", "scheduled", "resolved"] as const;
export const reportStatuses = ["pending", ...publicReportStatuses, "rejected"] as const;
export const cleanupStatuses = ["scheduled", "cancelled", "completed"] as const;
export const participationStates = ["joined", "withdrawn"] as const;
export const evidenceKinds = ["before", "after"] as const;
export const evidenceMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export const stockItems = ["water_l", "ors_sachet"] as const;
export const movementKinds = ["opening", "usage", "receipt"] as const;
export const restockStates = ["pending", "approved", "rejected", "received"] as const;
export const cityLayers = ["water", "shade", "waste", "cleanups"] as const;

export type AccountRole = (typeof accountRoles)[number];
export type StationStatus = (typeof stationStatuses)[number];
export type StationSource = (typeof stationSources)[number];
export type FreshnessState = (typeof freshnessStates)[number];
export type ReportCategory = (typeof reportCategories)[number];
export type ReportSeverity = (typeof reportSeverities)[number];
export type PublicReportStatus = (typeof publicReportStatuses)[number];
export type ReportStatus = (typeof reportStatuses)[number];
export type CleanupStatus = (typeof cleanupStatuses)[number];
export type ParticipationState = (typeof participationStates)[number];
export type EvidenceKind = (typeof evidenceKinds)[number];
export type EvidenceMimeType = (typeof evidenceMimeTypes)[number];
export type StockItem = (typeof stockItems)[number];
export type MovementKind = (typeof movementKinds)[number];
export type RestockState = (typeof restockStates)[number];
export type CityLayer = (typeof cityLayers)[number];

export type Profile =
  | { userId: Uuid; role: "operator"; stationId: Uuid }
  | { userId: Uuid; role: "citizen" | "admin"; stationId: null };

export interface StationResources {
  water: boolean | null;
  ors: boolean | null;
  shade: boolean | null;
  cooling: boolean | null;
  aid: boolean | null;
}

export interface PublicStation extends Coordinates, StationResources {
  id: Uuid;
  name: string;
  kind: string;
  area: string;
  address: string;
  hours: string;
  status: StationStatus;
  source: StationSource;
  checkedAt: Timestamp | null;
  version: number;
  isDemo: boolean;
}

export interface StationFreshness {
  state: FreshnessState;
  ageMinutes: number | null;
}

export interface NearbyReliefPoint {
  station: PublicStation;
  distanceM: number;
  freshness: StationFreshness & { state: "confirmed"; ageMinutes: number };
  eligibleFor: readonly ("water" | "shade")[];
}

export interface PublicWasteReport extends Coordinates {
  id: Uuid;
  category: ReportCategory;
  severity: ReportSeverity;
  status: PublicReportStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  isDemo: boolean;
}

export interface PublicCleanupEvent extends Coordinates {
  id: Uuid;
  reportId: Uuid | null;
  title: string;
  venue: string;
  startsAt: Timestamp;
  endsAt: Timestamp;
  capacity: number;
  joinedCount: number;
  status: CleanupStatus;
  summary: string | null;
  isDemo: boolean;
}

export interface CleanupDetail {
  event: PublicCleanupEvent;
  nearbyRelief: readonly NearbyReliefPoint[];
}

export interface CityLayers {
  reports: readonly PublicWasteReport[];
  cleanups: readonly PublicCleanupEvent[];
}

export interface ReliefSnapshot {
  stations: readonly PublicStation[];
  asOf: Timestamp;
}

export interface WeatherSnapshot {
  tempC: number | null;
  feelsC: number | null;
  rhPct: number | null;
  modelTime: Timestamp | null;
  fetchedAt: Timestamp;
  ageMinutes: number | null;
  heatIndexC: number | null;
  band: "below_threshold" | "caution" | "extreme_caution" | "danger" | "extreme_danger" | null;
  source: "open-meteo" | "demo";
  isStale?: boolean;
  hourly?: readonly { at: Timestamp; tempC: number; rhPct: number | null; feelsC: number | null }[];
  daily?: readonly { at: Timestamp; minC: number; maxC: number }[];
}

export type RouteMode = "walk" | "road";

export interface RouteRequest {
  via?: LngLat;
  from: LngLat;
  to: LngLat;
  mode: RouteMode;
}

export interface RouteLeg { distanceM: number; durationS: number }
export interface RouteResponse {
  waypoint?: { index: number; offsetM: number; legs: [RouteLeg, RouteLeg] };
  geometry: { type: "LineString"; coordinates: readonly LngLat[] };
  distanceM: number;
  durationS: number;
  profile: "foot-walking" | "driving-car";
  source: "openrouteservice" | "demo";
  attribution: string;
}
