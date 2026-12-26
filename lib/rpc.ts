import type {
  CleanupEvent,
  PrivateWasteReport,
  ReportEvidence,
  RestockRequest,
  SqlFields,
} from "./database.types";
import type { Result } from "./errors";
import type {
  CityLayers,
  CleanupStatus,
  Coordinates,
  ParticipationState,
  PublicReportStatus,
  PublicStation,
  ReportCategory,
  ReportSeverity,
  StationResources,
  StationStatus,
  StockItem,
  Timestamp,
  Uuid,
} from "./types";

export interface CityLayerFilters {
  reportId?: Uuid;
  cleanupId?: Uuid;
  reportCategory?: ReportCategory;
  reportSeverity?: ReportSeverity;
  reportStatuses?: readonly PublicReportStatus[];
  cleanupStatuses?: readonly CleanupStatus[];
}

export interface SubmitReportRequest extends Coordinates {
  id: Uuid;
  category: ReportCategory;
  severity: ReportSeverity;
  description: string;
  stationId?: Uuid;
}

export interface ReviewReportRequest {
  id: Uuid;
  expectedVersion: number;
  action: "verify" | "reject";
}

export interface ReviewReportResponse {
  status: "verified" | "rejected";
  version: number;
}

export interface CreateCleanupRequest extends Coordinates {
  id: Uuid;
  reportId: Uuid;
  expectedReportVersion: number;
  title: string;
  venue: string;
  startsAt: Timestamp;
  endsAt: Timestamp;
  capacity: number;
}

export interface CleanupMutationResponse {
  event: CleanupEvent;
  report: PrivateWasteReport;
}

export interface SetParticipationRequest {
  eventId: Uuid;
  action: "join" | "leave";
}

export interface SetParticipationResponse {
  state: ParticipationState;
  joinedCount: number;
}

export type ManageCleanupRequest = { id: Uuid; expectedVersion: number } & (
  | { action: "cancel"; summary?: never }
  | { action: "complete"; summary: string }
);

export interface ConfirmStationRequest extends StationResources {
  stationId: Uuid;
  expectedVersion: number;
  status: StationStatus;
}

export interface RecordUsageRequest {
  stationId: Uuid;
  item: StockItem;
  amount: number;
  actionId: Uuid;
}

export interface RecordUsageResponse {
  movementId: Uuid;
  balance: number;
}

export type ManageRestockRequest = { id: Uuid } & (
  | { action: "request"; stationId: Uuid; item: StockItem; amount: number }
  | { action: "approve" | "reject"; stationId?: never; item?: never; amount?: never }
  | { action: "receive"; stationId?: never; item?: never; amount: number }
);

export type AttachEvidenceRequest = {
  id: Uuid;
  reportId: Uuid;
  storagePath: string;
} & ({ kind: "before"; eventId?: never } | { kind: "after"; eventId: Uuid });

export interface RpcContracts {
  civic_view: {Args: Record<string, never>;Returns:import("./civic").Snapshot};
  civic_act: {Args: {cmd:string;payload:Record<string,unknown>}; Returns:string};
  submit_relief_request: { Args: SqlFields<Coordinates & { id: Uuid; kind: string; description: string }>; Returns: Uuid };
  save_station_details: {
    Args: { id: Uuid; version: number | null; name: string | null; kind: string | null; area: string | null; address: string | null; hours: string; lat: number | null; lng: number | null };
    Returns: number;
  };
  save_station_occupancy: { Args: { station_id: Uuid; capacity: number; occupancy: number }; Returns: null };
  manage_cleanup_task: { Args: { id: Uuid; event_id: Uuid; action: "add" | "complete" | "reopen"; title?: string }; Returns: null };
  configure_inventory: { Args: { station_id: Uuid; item: StockItem; initial_qty: number; low_qty: number; next_supply_at: Timestamp | null }; Returns: null };
  assign_operator: { Args: { user_id: Uuid; station_id: Uuid }; Returns: null };
  get_city_layers: { Args: SqlFields<CityLayerFilters>; Returns: CityLayers };
  submit_civic_report: { Args: SqlFields<SubmitReportRequest> & {landmark:string}; Returns: SqlFields<PrivateWasteReport> };
  submit_report: { Args: SqlFields<SubmitReportRequest>; Returns: SqlFields<PrivateWasteReport> };
  review_report: { Args: SqlFields<ReviewReportRequest>; Returns: SqlFields<ReviewReportResponse> };
  create_cleanup: {
    Args: SqlFields<CreateCleanupRequest>;
    Returns: { event: SqlFields<CleanupEvent>; report: SqlFields<PrivateWasteReport> };
  };
  set_participation: {
    Args: SqlFields<SetParticipationRequest>;
    Returns: SqlFields<SetParticipationResponse>;
  };
  manage_cleanup: {
    Args: SqlFields<ManageCleanupRequest>;
    Returns: { event: SqlFields<CleanupEvent>; report: SqlFields<PrivateWasteReport> };
  };
  confirm_station: { Args: SqlFields<ConfirmStationRequest>; Returns: SqlFields<PublicStation> };
  record_usage: { Args: SqlFields<RecordUsageRequest>; Returns: SqlFields<RecordUsageResponse> };
  manage_restock: { Args: SqlFields<ManageRestockRequest>; Returns: SqlFields<RestockRequest> };
  attach_evidence: { Args: SqlFields<AttachEvidenceRequest>; Returns: SqlFields<ReportEvidence> };
}

export interface CityMutations {
  submitReport(request: SubmitReportRequest & {landmark?:string}): Promise<Result<PrivateWasteReport>>;
  reviewReport(request: ReviewReportRequest): Promise<Result<ReviewReportResponse>>;
  createCleanup(request: CreateCleanupRequest): Promise<Result<CleanupMutationResponse>>;
  setParticipation(request: SetParticipationRequest): Promise<Result<SetParticipationResponse>>;
  manageCleanup(request: ManageCleanupRequest): Promise<Result<CleanupMutationResponse>>;
}

export interface ReliefMutations {
  confirmStation(request: ConfirmStationRequest): Promise<Result<PublicStation>>;
}

export interface StockMutations {
  recordUsage(request: RecordUsageRequest): Promise<Result<RecordUsageResponse>>;
  manageRestock(request: ManageRestockRequest): Promise<Result<RestockRequest>>;
}

export interface EvidenceMutations {
  attachEvidence(request: AttachEvidenceRequest): Promise<Result<ReportEvidence>>;
}
