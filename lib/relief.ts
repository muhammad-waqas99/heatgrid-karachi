import type { DatabaseRows } from "./database.types";
import type { ContractError, Result } from "./errors";
import type { AccountQueries, PublicQueries } from "./queries";
import type { ReliefMutations } from "./rpc";
import { parseSessionProfile } from "./session-profile";
import { getSupabaseBrowserClient } from "./supabase";
import { stationStatuses } from "./types";
import type { PublicStation, WeatherSnapshot } from "./types";

export const reliefUnavailable = {
  code: "provider_unavailable",
  status: 503,
  message: "Station data is currently unavailable. Try refreshing.",
} satisfies ContractError;
const weatherUnavailable = {
  code: "provider_unavailable",
  status: 503,
  message: "Current Karachi weather is temporarily unavailable.",
} satisfies ContractError;
const unauthenticated = {
  code: "unauthenticated",
  status: 401,
  message: "Sign in to continue.",
} satisfies ContractError;
const forbidden = {
  code: "forbidden",
  status: 403,
  message: "This action is limited to the operator assigned to this station.",
} satisfies ContractError;
const invalidInput = {
  code: "invalid_input",
  status: 400,
  message: "Provide a valid station ID, version and status.",
} satisfies ContractError;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const stationColumns = "id,name,kind,area,address,hours,lat,lng,status,water,ors,shade,cooling,aid,source,checked_at,version,is_demo";

function mapStation(row: DatabaseRows["stations"]): PublicStation {
  const { checked_at: checkedAt, is_demo: isDemo, ...station } = row;
  return { ...station, checkedAt, isDemo };
}

export async function getRelief(signal?: AbortSignal): ReturnType<PublicQueries["getRelief"]> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: reliefUnavailable };

  try {
    const timeout = AbortSignal.timeout(8_000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const result = await client.from("stations").select(stationColumns).order("id").abortSignal(requestSignal);
    if (result.error) return { ok: false, error: reliefUnavailable };

    return { ok: true, data: { stations: result.data.map(mapStation), asOf: new Date().toISOString() } };
  } catch {
    return { ok: false, error: reliefUnavailable };
  }
}

export const getStation: PublicQueries["getStation"] = async (id) => {
  if (!uuidPattern.test(id)) return { ok: false, error: invalidInput };
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: reliefUnavailable };

  try {
    const { data, error } = await client.from("stations").select(stationColumns).eq("id", id).maybeSingle();
    if (error) return { ok: false, error: reliefUnavailable };
    return { ok: true, data: data ? mapStation(data) : null };
  } catch {
    return { ok: false, error: reliefUnavailable };
  }
};

export const getAssignedStation: AccountQueries["getAssignedStation"] = async () => {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: reliefUnavailable };

  try {
    const session = await client.auth.getUser();
    if (session.error?.status && session.error.status >= 500) return { ok: false, error: reliefUnavailable };
    if (!session.data.user) return { ok: false, error: unauthenticated };

    const userId = session.data.user.id;
    const { data, error } = await client.from("profiles").select("user_id, role, station_id").eq("user_id", userId).maybeSingle();
    if (error) return { ok: false, error: reliefUnavailable };

    const profile = parseSessionProfile(data, userId);
    if (profile?.role !== "operator") return { ok: false, error: forbidden };
    const station = await getStation(profile.stationId);
    if (!station.ok) return station;
    if (!station.data) return { ok: false, error: { code: "not_found", status: 404, message: "The assigned station could not be found." } };

    return { ok: true, data: { station: station.data } };
  } catch {
    return { ok: false, error: reliefUnavailable };
  }
};

function confirmationError(code?: string): ContractError {
  switch (code) {
    case "PT400": return invalidInput;
    case "PT401":
    case "PGRST301": return unauthenticated;
    case "42501":
    case "PT403": return forbidden;
    case "PT409": return {
      code: "conflict",
      status: 409,
      message: "Refresh the station and check its latest status and resource availability before retrying.",
    };
    default: return reliefUnavailable;
  }
}

export const confirmStation: ReliefMutations["confirmStation"] = async (request) => {
  const { stationId, expectedVersion, status, water, ors, shade, cooling, aid } = request;
  if (!uuidPattern.test(stationId) || !Number.isInteger(expectedVersion) || expectedVersion < 1
    || expectedVersion > 2_147_483_647 || !stationStatuses.includes(status)
    || ![water, ors, shade, cooling, aid].every((flag) => flag === null || typeof flag === "boolean")) {
    return { ok: false, error: invalidInput };
  }

  const client = getSupabaseBrowserClient();
  if (!client || (typeof navigator !== "undefined" && !navigator.onLine)) return { ok: false, error: reliefUnavailable };

  try {
    const { data: { session }, error: sessionError } = await client.auth.getSession();
    if (sessionError) return { ok: false, error: confirmationError(sessionError.code) };
    if (!session) return { ok: false, error: unauthenticated };

    const { data, error } = await client.rpc("confirm_station", {
      station_id: stationId,
      expected_version: expectedVersion,
      status,
      water,
      ors,
      shade,
      cooling,
      aid,
    }).single();

    if (error || !data) return { ok: false, error: confirmationError(error?.code) };
    return { ok: true, data: mapStation(data) };
  } catch {
    return { ok: false, error: reliefUnavailable };
  }
};

export async function getWeather(signal?: AbortSignal): Promise<Result<WeatherSnapshot>> {
  try {
    const response = await fetch("/api/weather", { signal, cache: "no-store" });
    if (response.status === 429) {
      return { ok: false, error: { code: "rate_limited", status: 429, message: "Weather is temporarily rate limited." } };
    }
    if (!response.ok) return { ok: false, error: weatherUnavailable };

    const data: WeatherSnapshot = await response.json();
    if (data?.source !== "open-meteo") return { ok: false, error: weatherUnavailable };
    return { ok: true, data };
  } catch {
    return { ok: false, error: weatherUnavailable };
  }
}
