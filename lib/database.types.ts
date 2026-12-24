import type {
  CleanupStatus,
  EvidenceKind,
  MovementKind,
  ParticipationState,
  Profile,
  PublicCleanupEvent,
  PublicStation,
  PublicWasteReport,
  ReportStatus,
  RestockState,
  StockItem,
  Timestamp,
  Uuid,
} from "./types";

export interface Inventory {
  stationId: Uuid;
  item: StockItem;
  qty: number;
  lowQty: number;
  nextSupplyAt: Timestamp | null;
  trackedSince: Timestamp;
  updatedAt: Timestamp;
}

export interface StockMovement {
  id: Uuid;
  stationId: Uuid;
  item: StockItem;
  kind: MovementKind;
  delta: number;
  actorId: Uuid;
  at: Timestamp;
  restockId: Uuid | null;
  actionId: Uuid;
}

export interface RestockRequest {
  id: Uuid;
  stationId: Uuid;
  item: StockItem;
  amount: number;
  state: RestockState;
  requestedBy: Uuid;
  decidedBy: Uuid | null;
  receivedBy: Uuid | null;
  createdAt: Timestamp;
  decidedAt: Timestamp | null;
  receivedAt: Timestamp | null;
}

export interface PlanningZone {
  id: string;
  centerLat: number;
  centerLng: number;
  pop: number;
  activity: number;
  demand: number;
  siteName: string | null;
  siteLat: number | null;
  siteLng: number | null;
  eligible: boolean;
}

export interface PrivateWasteReport extends Omit<PublicWasteReport, "status"> {
  reporterId: Uuid;
  description: string;
  publicLat: number | null;
  publicLng: number | null;
  status: ReportStatus;
  stationId: Uuid | null;
  version: number;
}

export interface CleanupEvent extends Omit<PublicCleanupEvent, "joinedCount" | "status"> {
  organizerId: Uuid;
  status: CleanupStatus;
  version: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CleanupParticipant {
  eventId: Uuid;
  userId: Uuid;
  state: ParticipationState;
  joinedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ReportEvidence {
  id: Uuid;
  reportId: Uuid;
  eventId: Uuid | null;
  uploaderId: Uuid;
  kind: EvidenceKind;
  storagePath: string;
  createdAt: Timestamp;
}

type SnakeCase<Key extends string> = Key extends `${infer First}${infer Rest}`
  ? `${First extends Lowercase<First> ? First : `_${Lowercase<First>}`}${SnakeCase<Rest>}`
  : Key;

export type SqlFields<Fields> = {
  [Key in keyof Fields as Key extends string ? SnakeCase<Key> : never]: Fields[Key];
};

export interface ReportStatusHistory {
  reportId: Uuid;
  version: number;
  status: ReportStatus;
  changedAt: Timestamp;
}

export interface CitizenSettings {
  userId: Uuid;
  displayName: string;
  waterBreakMinutes: number;
}

export interface ReliefRequest {
  id: Uuid;
  userId: Uuid;
  kind: "water_station" | "cooling_shelter" | "resource_shortage";
  lat: number;
  lng: number;
  description: string;
  state: "pending" | "reviewed" | "closed";
  createdAt: Timestamp;
}

export interface ReliefPartner {
  id: Uuid;
  name: string;
  category: "community" | "nonprofit" | "government" | "business";
  stationId: Uuid | null;
  active: boolean;
}

export interface StationOperations {
  stationId: Uuid;
  capacity: number;
  occupancy: number;
  updatedAt: Timestamp;
}

export interface CleanupTask {
  id: Uuid;
  eventId: Uuid;
  title: string;
  completedAt: Timestamp | null;
  createdAt: Timestamp;
}

export interface OperationsWrites {
  citizen_settings: {
    Insert: Omit<SqlFields<CitizenSettings>, "user_id">;
    Update: Omit<SqlFields<CitizenSettings>, "user_id">;
  };
  relief_requests: { Insert: never; Update: Pick<ReliefRequest, "state"> };
  relief_partners: { Insert: SqlFields<ReliefPartner>; Update: Omit<SqlFields<ReliefPartner>, "id"> };
}

export interface DatabaseRows {
  profiles: SqlFields<Profile>;
  stations: SqlFields<PublicStation>;
  inventory: SqlFields<Inventory>;
  movements: SqlFields<StockMovement>;
  restocks: SqlFields<RestockRequest>;
  zones: SqlFields<PlanningZone>;
  waste_reports: SqlFields<PrivateWasteReport>;
  cleanup_events: SqlFields<CleanupEvent>;
  cleanup_participants: SqlFields<CleanupParticipant>;
  report_evidence: SqlFields<ReportEvidence>;
  report_status_history: SqlFields<ReportStatusHistory>;
  citizen_settings: SqlFields<CitizenSettings>;
  relief_requests: SqlFields<ReliefRequest>;
  relief_partners: SqlFields<ReliefPartner>;
  station_operations: SqlFields<StationOperations>;
  cleanup_tasks: SqlFields<CleanupTask>;
}
