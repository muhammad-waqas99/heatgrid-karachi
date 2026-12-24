import type { UseCityData } from "../hooks/useCityData";
import type { UseReliefData } from "../hooks/useReliefData";
import type { UseSession } from "../hooks/useSession";
import type { DatabaseRows } from "../lib/database.types";
import type { RpcContracts } from "../lib/rpc";
import type { PublicCleanupEvent, PublicWasteReport } from "../lib/types";

type Assert<Condition extends true> = Condition;

type Exact<Left, Right> =
  [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false;

type PrivateReportKeys = "reporterId" | "description" | "publicLat" | "publicLng" | "evidence" | "version";
type PrivateCleanupKeys = "organizerId" | "userId" | "roster" | "participants" | "membership" | "version";

export type PublicProjectionChecks = [
  Assert<Exact<Extract<keyof PublicWasteReport, PrivateReportKeys>, never>>,
  Assert<Exact<Extract<keyof PublicCleanupEvent, PrivateCleanupKeys>, never>>,
  Assert<Exact<RpcContracts["get_city_layers"]["Returns"]["reports"][number], PublicWasteReport>>,
  Assert<Exact<RpcContracts["get_city_layers"]["Returns"]["cleanups"][number], PublicCleanupEvent>>,
];

export type SqlCompatibilityChecks = [
  Assert<Exact<keyof DatabaseRows,
    | "profiles" | "stations" | "inventory" | "movements" | "restocks" | "zones"
    | "waste_reports" | "cleanup_events" | "cleanup_participants" | "report_evidence"
    | "report_status_history" | "citizen_settings" | "relief_requests" | "relief_partners" | "station_operations" | "cleanup_tasks"
  >>,
  Assert<Exact<keyof RpcContracts["submit_report"]["Args"],
    "id" | "category" | "severity" | "description" | "lat" | "lng" | "station_id"
  >>,
  Assert<Exact<keyof RpcContracts["create_cleanup"]["Args"],
    "id" | "report_id" | "expected_report_version" | "title" | "venue" |
    "lat" | "lng" | "starts_at" | "ends_at" | "capacity"
  >>,
  Assert<Exact<keyof RpcContracts["confirm_station"]["Args"],
    "station_id" | "expected_version" | "status" | "water" | "ors" | "shade" | "cooling" | "aid"
  >>,
  Assert<Exact<keyof RpcContracts["set_participation"]["Returns"], "state" | "joined_count">>,
];

export type HookCompatibilityChecks = [
  Assert<ReturnType<UseCityData> extends ReturnType<UseReliefData> ? true : false>,
  Assert<Exact<ReturnType<UseSession>["session"]["status"],
    "loading" | "guest" | "profile_missing" | "authenticated"
  >>,
];
