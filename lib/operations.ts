import type { DatabaseRows, CitizenSettings, ReliefPartner, ReliefRequest, StationOperations } from "./database.types";
import type { ContractError, Result } from "./errors";
import type { RpcContracts } from "./rpc";
import { getSupabaseBrowserClient } from "./supabase";

type QueryResult<Data> = { data: Data | null; error: { code?: string } | null };
const unavailable: ContractError = { code: "provider_unavailable", status: 503, message: "City operations data is unavailable." };

function operationError(code?: string): ContractError {
  switch (code) {
    case "PGRST205":
    case "PGRST204":
    case "PGRST202": return { ...unavailable, message: "This feature is missing from the connected Supabase API (" + code + "). Check the database migrations and schema cache." };
    case "PT400":
    case "23503":
    case "23514": return { code: "invalid_input", status: 400, message: "Check the values and choose an existing station if required." };
    case "42501": return { code: "forbidden", status: 403, message: "This operation is outside your account permissions." };
    case "PT404": return { code: "not_found", status: 404, message: "This record could not be found." };
    case "PT409": return { code: "conflict", status: 409, message: "This record changed. Refresh and try again." };
    case "PT429": return { code: "rate_limited", status: 429, message: "You have reached today's limit for relief requests." };
    default: return unavailable;
  }
}

async function runOperation<Data>(
  execute: (client: NonNullable<ReturnType<typeof getSupabaseBrowserClient>>, signal: AbortSignal) => PromiseLike<QueryResult<Data>>,
): Promise<Result<Data | null>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: unavailable };
  try {
    const result = await execute(client, AbortSignal.timeout(8000));
    return result.error ? { ok: false, error: operationError(result.error.code) } : { ok: true, data: result.data };
  } catch {
    return { ok: false, error: unavailable };
  }
}

export function getReportHistory(id: string) {
  return runOperation((client, signal) => client.from("report_status_history").select("version,status,changed_at")
    .eq("report_id", id).order("version").abortSignal(signal));
}

export function getCitizenSettings(userId: string) {
  return runOperation<Pick<DatabaseRows["citizen_settings"], "display_name" | "water_break_minutes">>((client, signal) => client.from("citizen_settings").select("display_name,water_break_minutes")
    .eq("user_id", userId).abortSignal(signal).maybeSingle());
}

export function saveCitizenSettings(settings: Omit<CitizenSettings, "userId">, exists: boolean) {
  const changes = { display_name: settings.displayName, water_break_minutes: settings.waterBreakMinutes };
  return runOperation((client, signal) => {
    const table = client.from("citizen_settings");
    return (exists ? table.update(changes) : table.insert(changes)).select("display_name,water_break_minutes").abortSignal(signal).single();
  });
}

export function getReliefRequests(userId?: string) {
  return runOperation((client, signal) => {
    const query = client.from("relief_requests").select("*").order("created_at", { ascending: false }).limit(100);
    if (userId) query.eq("user_id", userId);
    return query.abortSignal(signal);
  });
}

export function submitReliefRequest(input: RpcContracts["submit_relief_request"]["Args"]) {
  return runOperation((client, signal) => client.rpc("submit_relief_request", input).abortSignal(signal));
}

export function reviewReliefRequest(id: string, state: Exclude<ReliefRequest["state"], "pending">) {
  return runOperation((client, signal) => client.from("relief_requests").update({ state }).eq("id", id).select("id").abortSignal(signal).single());
}

export function getPartners() {
  return runOperation((client, signal) => client.from("relief_partners").select("*").order("name").limit(100).abortSignal(signal));
}

export function savePartner(input: ReliefPartner, exists: boolean) {
  const changes = { name: input.name, category: input.category, station_id: input.stationId, active: input.active };
  return runOperation((client, signal) => {
    const table = client.from("relief_partners");
    return (exists ? table.update(changes).eq("id", input.id) : table.insert({ ...changes, id: input.id }))
      .select("id").abortSignal(signal).single();
  });
}

export function listOperators() {
  return runOperation((client, signal) => client.from("profiles").select("user_id,station_id")
    .eq("role", "operator").order("user_id").abortSignal(signal));
}

export function assignOperator(userId: string, stationId: string) {
  return runOperation((client, signal) => client.rpc("assign_operator", { user_id: userId, station_id: stationId }).abortSignal(signal));
}

export function saveStationDetails(input: RpcContracts["save_station_details"]["Args"]) {
  return runOperation((client, signal) => client.rpc("save_station_details", input).abortSignal(signal));
}

export function getStationOperations(stationId: string) {
  return runOperation<Pick<DatabaseRows["station_operations"], "capacity" | "occupancy" | "updated_at">>((client, signal) => client.from("station_operations").select("capacity,occupancy,updated_at")
    .eq("station_id", stationId).abortSignal(signal).maybeSingle());
}

export function saveStationOperations(input: Pick<StationOperations, "stationId" | "capacity" | "occupancy">) {
  return runOperation((client, signal) => client.rpc("save_station_occupancy", {
    station_id: input.stationId, capacity: input.capacity, occupancy: input.occupancy,
  }).abortSignal(signal));
}

export function configureInventory(input: RpcContracts["configure_inventory"]["Args"]) {
  return runOperation((client, signal) => client.rpc("configure_inventory", input).abortSignal(signal));
}

export function getCleanupTasks(id: string) {
  return runOperation((client, signal) => client.from("cleanup_tasks").select("id,title,completed_at")
    .eq("event_id", id).order("created_at").order("id").abortSignal(signal));
}

export function manageCleanupTask(input: RpcContracts["manage_cleanup_task"]["Args"]) {
  return runOperation((client, signal) => client.rpc("manage_cleanup_task", input).abortSignal(signal));
}
