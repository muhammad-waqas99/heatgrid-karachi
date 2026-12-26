import type {
  CleanupEvent,
  CleanupParticipant,
  Inventory,
  PlanningZone,
  PrivateWasteReport,
  ReportEvidence,
  RestockRequest,
  StockMovement,
} from "./database.types";
import type { Result } from "./errors";
import type { CityLayerFilters } from "./rpc";
import type {
  CityLayers,
  CleanupDetail,
  Profile,
  PublicCleanupEvent,
  PublicStation,
  PublicWasteReport,
  ReliefSnapshot,
  ReportStatus,
  RouteRequest,
  RouteResponse,
  Timestamp,
  Uuid,
  WeatherSnapshot,
} from "./types";

export interface OwnCleanupMembership extends Omit<CleanupParticipant, "userId"> {
  event: PublicCleanupEvent;
}

export interface CitizenActivity {
  reports: readonly PrivateWasteReport[];
  memberships: readonly OwnCleanupMembership[];
}

export interface AdminCommunitySnapshot {
  reports: readonly PrivateWasteReport[];
  cleanups: readonly CleanupEvent[];
}

export interface OperatorSnapshot {
  station: PublicStation;
}

export interface StationStockSnapshot {
  inventory: readonly Inventory[];
  movements: readonly StockMovement[];
  restocks: readonly RestockRequest[];
}

export interface PublicQueries {
  getRelief(): Promise<Result<ReliefSnapshot>>;
  getStation(id: Uuid): Promise<Result<PublicStation | null>>;
  getCityLayers(filters?: CityLayerFilters): Promise<Result<CityLayers>>;
  getPublicReport(id: Uuid): Promise<Result<PublicWasteReport | null>>;
  getCleanup(id: Uuid): Promise<Result<CleanupDetail | null>>;
  getWeather(): Promise<Result<WeatherSnapshot>>;
}

export interface AccountQueries {
  getOwnProfile(): Promise<Result<Profile | null>>;
  getOwnActivity(): Promise<Result<CitizenActivity>>;
  getPrivateReport(id: Uuid): Promise<Result<PrivateWasteReport | null>>;
  getAssignedStation(): Promise<Result<OperatorSnapshot>>;
}

export interface AdminQueries {
  getCommunity(status?: ReportStatus): Promise<Result<AdminCommunitySnapshot>>;
  getCleanupRoster(eventId: Uuid): Promise<Result<readonly CleanupParticipant[]>>;
}

export interface StockQueries {
  getStationStock(stationId: Uuid, windowStart: Timestamp): Promise<Result<StationStockSnapshot>>;
}

export interface PlanningQueries {
  getPlanningZones(): Promise<Result<readonly PlanningZone[]>>;
}

export interface RoutingQueries {
  getRoute(request: RouteRequest, signal?: AbortSignal): Promise<Result<RouteResponse>>;
}

export interface EvidenceQueries {
  getReportEvidence(reportId: Uuid): Promise<Result<readonly ReportEvidence[]>>;
  getEvidenceUrl(id: Uuid): Promise<Result<{ url: string; expiresAt: Timestamp }>>;
}
