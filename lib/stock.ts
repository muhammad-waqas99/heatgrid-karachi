import type { DatabaseRows } from "./database.types";
import type { ContractError, Result } from "./errors";
import type { StationStockSnapshot } from "./queries";
import type { RpcContracts, StockMutations } from "./rpc";
import { getSupabaseBrowserClient } from "./supabase";
import { stockItems } from "./types";
import { isValidUuid, isValidVersion } from "./validation";

export const stockUnavailable = {
  code: "provider_unavailable", status: 503, message: "Stock data is temporarily unavailable.",
} satisfies ContractError;

function stockError(code?: string): ContractError {
  switch (code) {
    case "PT400": return { code: "invalid_input", status: 400, message: "Choose a supply and enter a valid positive quantity." };
    case "PT401":
    case "PGRST301": return { code: "unauthenticated", status: 401, message: "Sign in to manage stock." };
    case "42501": return { code: "forbidden", status: 403, message: "This stock action is outside your role or station assignment." };
    case "PT404": return { code: "not_found", status: 404, message: "That station supply or request could not be found." };
    case "PT409": return { code: "conflict", status: 409, message: "Refresh and check the balance, request status and quantity before trying again." };
    default: return stockUnavailable;
  }
}

function mapRestock(row: DatabaseRows["restocks"]) {
  const {
    station_id: stationId, requested_by: requestedBy, decided_by: decidedBy, received_by: receivedBy,
    created_at: createdAt, decided_at: decidedAt, received_at: receivedAt, ...restock
  } = row;
  return { ...restock, stationId, requestedBy, decidedBy, receivedBy, createdAt, decidedAt, receivedAt };
}

export async function getSupplySnapshot(stationId?: string): Promise<Result<StationStockSnapshot>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: stockUnavailable };
  if (stationId && !isValidUuid(stationId)) return { ok: false, error: stockError("PT400") };

  try {
    const start = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const inventory = client.from("inventory").select("*").order("station_id").order("item");
    const restocks = client.from("restocks").select("*").order("created_at", { ascending: false }).order("id");
    if (stationId) {
      inventory.eq("station_id", stationId);
      restocks.eq("station_id", stationId);
    }

    const signal = AbortSignal.timeout(8000);
    const [items, requests] = await Promise.all([inventory.abortSignal(signal), restocks.abortSignal(signal)]);
    const movements: DatabaseRows["movements"][] = [];
    const pageSize = 500;
    const cutoff = new Date().toISOString();
    for (let offset = 0; ; offset += pageSize) {
      const query = client.from("movements").select("*").gte("at", start).lt("at", cutoff)
        .order("at", { ascending: false }).order("id").range(offset, offset + pageSize - 1);
      if (stationId) query.eq("station_id", stationId);
      const page = await query.abortSignal(signal);
      if (page.error) return { ok: false, error: stockError(page.error.code) };
      movements.push(...page.data);
      if (page.data.length < pageSize) break;
    }
     if (items.error || requests.error) {
      return { ok: false, error: stockError(items.error?.code ?? requests.error?.code) };
    }

    return {
      ok: true,
      data: {
        inventory: items.data.map(({ station_id: stationId, low_qty: lowQty, next_supply_at: nextSupplyAt, tracked_since: trackedSince, updated_at: updatedAt, ...stock }) => ({
          ...stock, stationId, lowQty, nextSupplyAt, trackedSince, updatedAt,
        })),
        movements: movements.map(({ station_id: stationId, actor_id: actorId, restock_id: restockId, action_id: actionId, ...movement }) => ({
          ...movement, stationId, actorId, restockId, actionId,
        })),
        restocks: requests.data.map(mapRestock),
      },
    };
  } catch {
    return { ok: false, error: stockUnavailable };
  }
}

export const recordUsage: StockMutations["recordUsage"] = async ({ stationId, item, amount, actionId }) => {
  if (!isValidUuid(stationId) || !stockItems.includes(item) || !isValidVersion(amount) || !isValidUuid(actionId)) {
    return { ok: false, error: stockError("PT400") };
  }
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: stockUnavailable };
  try {
    const { data, error } = await client.rpc("record_usage", {
      station_id: stationId, item, amount, action_id: actionId,
    }).abortSignal(AbortSignal.timeout(8000));
    if (error || !data) return { ok: false, error: stockError(error?.code) };
    return { ok: true, data: { movementId: data.movement_id, balance: data.balance } };
  } catch {
    return { ok: false, error: stockUnavailable };
  }
};

export const manageRestock: StockMutations["manageRestock"] = async (input) => {
  const { id, action } = input;
  if (!isValidUuid(id)) return { ok: false, error: stockError("PT400") };
  let args: RpcContracts["manage_restock"]["Args"];
  switch (action) {
    case "request":
      if (!isValidUuid(input.stationId) || !stockItems.includes(input.item) || !isValidVersion(input.amount)) {
        return { ok: false, error: stockError("PT400") };
      }
      args = { id, action, station_id: input.stationId, item: input.item, amount: input.amount };
      break;
    case "receive":
      if (!isValidVersion(input.amount)) return { ok: false, error: stockError("PT400") };
      args = { id, action, amount: input.amount };
      break;
    case "approve":
    case "reject":
      args = { id, action };
      break;
  }
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: stockUnavailable };
  try {
    const { data, error } = await client.rpc("manage_restock", args).abortSignal(AbortSignal.timeout(8000)).single();
    if (error || !data) return { ok: false, error: stockError(error?.code) };
    return { ok: true, data: mapRestock(data) };
  } catch {
    return { ok: false, error: stockUnavailable };
  }
};

export const stockHistoryPageSize = 50;

export async function getStockHistory(stationId: string | undefined, page: number): Promise<Result<DatabaseRows["movements"][]>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: stockUnavailable };
  if ((stationId && !isValidUuid(stationId)) || !Number.isSafeInteger(page) || page < 0 || page > 100_000) {
    return { ok: false, error: stockError("PT400") };
  }
  try {
    const start = page * stockHistoryPageSize;
    const query = client.from("movements").select("*").order("at", { ascending: false }).order("id")
      .range(start, start + stockHistoryPageSize - 1);
    if (stationId) query.eq("station_id", stationId);
    const { data, error } = await query.abortSignal(AbortSignal.timeout(8000));
    return error ? { ok: false, error: stockError(error.code) } : { ok: true, data };
  } catch {
    return { ok: false, error: stockUnavailable };
  }
}
