import type { ContractError, Result } from "../errors";
import type { LngLat, RouteRequest, RouteResponse } from "../types";
import { isInKarachiDemoArea } from "../validation";

const invalid = {
  code: "invalid_input",
  status: 400,
  message: "Choose two different points inside the Karachi demo area.",
} satisfies ContractError;
const unavailable = {
  code: "provider_unavailable",
  status: 503,
  message: "Live routing is unavailable. You can still load the labelled sample trip.",
} satisfies ContractError;
const limited = {
  code: "rate_limited",
  status: 429,
  message: "Routing is temporarily rate limited. Try again shortly.",
} satisfies ContractError;
const noRoute = {
  code: "no_route",
  status: 422,
  message: "No route was found for the selected points and profile.",
} satisfies ContractError;

function isPoint(value: unknown): value is LngLat {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number" &&
    isInKarachiDemoArea({ lng: value[0], lat: value[1] })
  );
}

function parseRequest(value: unknown): RouteRequest | null {
  if (!value || typeof value !== "object") return null;
  const { from, to, mode, via }: Record<string, unknown> = { ...value };
  if (
    !isPoint(from) ||
    !isPoint(to) ||
    (from[0] === to[0] && from[1] === to[1]) ||
    (mode !== "walk" && mode !== "road")
  )
    return null;
  if (via !== undefined) {
    if (!isPoint(via) || [from, to].some((p) => p[0] === via[0] && p[1] === via[1])) return null;
    return { from, to, mode, via };
  }
  return { from, to, mode };
}

export async function readRouteRequest(request: Request): Promise<Result<RouteRequest>> {
  const origin = request.headers.get("origin");
  if (
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return {
      ok: false,
      error: { code: "forbidden", status: 403, message: "Open HeatGrid to request a route." },
    };
  }
  if (
    !request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ||
    !request.body ||
    Number(request.headers.get("content-length")) > 2048
  )
    return { ok: false, error: invalid };

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2048) {
        void reader.cancel().catch(() => undefined);
        return { ok: false, error: invalid };
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const parsed = parseRequest(JSON.parse(body));
    return parsed ? { ok: true, data: parsed } : { ok: false, error: invalid };
  } catch {
    return { ok: false, error: invalid };
  } finally {
    reader.releaseLock();
  }
}

function parseRoute(payload: unknown, profile: RouteResponse["profile"]): RouteResponse | null {
  if (!payload || typeof payload !== "object" || !("features" in payload) || !Array.isArray(payload.features))
    return null;
  for (const feature of payload.features as unknown[]) {
    if (!feature || typeof feature !== "object" || !("geometry" in feature) || !("properties" in feature))
      continue;
    const { geometry, properties } = feature;
    if (
      !geometry ||
      typeof geometry !== "object" ||
      !("type" in geometry) ||
      geometry.type !== "LineString" ||
      !("coordinates" in geometry) ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2 ||
      !geometry.coordinates.every(isPoint) ||
      !properties ||
      typeof properties !== "object" ||
      !("summary" in properties) ||
      !properties.summary ||
      typeof properties.summary !== "object"
    )
      continue;

    const { distance, duration }: Record<string, unknown> = { ...properties.summary };
    if (
      typeof distance !== "number" ||
      !Number.isFinite(distance) ||
      distance <= 0 ||
      typeof duration !== "number" ||
      !Number.isFinite(duration) ||
      duration <= 0
    )
      continue;

    return {
      geometry: { type: "LineString", coordinates: geometry.coordinates },
      distanceM: distance,
      durationS: duration,
      profile,
      source: "openrouteservice",
      attribution: "© openrouteservice.org by HeiGIT · © OpenStreetMap contributors",
    };
  }
  return null;
}

export function createRouteProvider(
  key: () => string | undefined,
  fetchRoute: typeof fetch = fetch,
  now = Date.now,
) {
  let intervalEnds = 0;
  let requests = 0;

  return async function getRoute(input: RouteRequest): Promise<Result<RouteResponse>> {
    const apiKey = key()?.trim();
    if (!apiKey) return { ok: false, error: unavailable };

    const time = now();
    if (time >= intervalEnds) {
      intervalEnds = time + 60_000;
      requests = 0;
    }
    if (requests >= 30) return { ok: false, error: limited };
    requests += 1;

    const profile = input.mode === "walk" ? "foot-walking" : "driving-car";
    try {
      const response = await fetchRoute(
        `https://api.heigit.org/openrouteservice/v2/directions/${profile}/geojson`,
        {
          method: "POST",
          headers: { Authorization: apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            coordinates: input.via ? [input.from, input.via, input.to] : [input.from, input.to],
            instructions: false,
            preference: "shortest",
          }),
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (!response.ok) {
        if (response.status === 429) return { ok: false, error: limited };
        if (response.status === 404 || response.status === 422) return { ok: false, error: noRoute };
        return { ok: false, error: unavailable };
      }
      const data = parseRoute(await response.json(), profile);
      return data ? { ok: true, data } : { ok: false, error: noRoute };
    } catch {
      return { ok: false, error: unavailable };
    }
  };
}

export const getRouteFromProvider = createRouteProvider(() => process.env.ORS_API_KEY);
