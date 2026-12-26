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
  // Next can normalize a loopback URL to localhost. Require the original
  // browser Host, scheme, port and same-origin fetch metadata to agree.
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const local =
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
    request.headers.get("sec-fetch-site") === "same-origin" &&
    ["localhost", "127.0.0.1"].some((name) => host === name + (url.port ? ":" + url.port : "")) &&
    origin === url.protocol + "//" + host;
  if ((origin && origin !== url.origin && !local) || request.headers.get("sec-fetch-site") === "cross-site") {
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

// A close pass elsewhere on the line is not proof of a reachable stop.
function gap(a: LngLat, b: LngLat) {
  const rad = Math.PI / 180;
  return 6371000 * rad * Math.hypot((a[0] - b[0]) * Math.cos(a[1] * rad), a[1] - b[1]);
}
function readLeg(value: unknown) {
  if (!value || typeof value !== "object" || !("distance" in value) || !("duration" in value)) return;
  const { distance, duration } = value;
  if (
    typeof distance === "number" &&
    Number.isFinite(distance) &&
    distance > 0 &&
    typeof duration === "number" &&
    Number.isFinite(duration) &&
    duration > 0
  )
    return { distanceM: distance, durationS: duration };
}
function parseRoute(
  payload: unknown,
  profile: RouteResponse["profile"],
  input: RouteRequest,
): RouteResponse | null {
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

    const points = geometry.coordinates;
    if (gap(input.from, points[0]) > 250 || gap(input.to, points[points.length - 1]) > 250) continue;
    let waypoint: RouteResponse["waypoint"];
    if (input.via) {
      const { way_points: indices, segments }: Record<string, unknown> = { ...properties };
      if (
        !Array.isArray(indices) ||
        indices.length !== 3 ||
        indices[0] !== 0 ||
        indices[2] !== points.length - 1 ||
        !Array.isArray(segments) ||
        segments.length !== 2
      )
        continue;
      const index = indices[1];
      if (!Number.isInteger(index) || index <= 0 || index >= points.length - 1) continue;
      const offsetM = gap(input.via, points[index]);
      const first = readLeg(segments[0]),
        second = readLeg(segments[1]);
      if (
        offsetM > 100 ||
        !first ||
        !second ||
        Math.abs(first.distanceM + second.distanceM - distance) > 1 ||
        Math.abs(first.durationS + second.durationS - duration) > 1
      )
        continue;
      waypoint = { index, offsetM, legs: [first, second] };
    }
    return {
      waypoint,
      geometry: { type: "LineString", coordinates: geometry.coordinates },
      distanceM: waypoint ? waypoint.legs[0].distanceM + waypoint.legs[1].distanceM : distance,
      durationS: waypoint ? waypoint.legs[0].durationS + waypoint.legs[1].durationS : duration,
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

  return async function getRoute(input: RouteRequest, signal?: AbortSignal): Promise<Result<RouteResponse>> {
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
            instructions: !!input.via,
            preference: "shortest",
          }),
          cache: "no-store",
          redirect: "error",
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6500)]) : AbortSignal.timeout(6500),
        },
      );
      if (!response.ok) {
        if (response.status === 429) return { ok: false, error: limited };
        if (response.status === 404 || response.status === 422) return { ok: false, error: noRoute };
        return { ok: false, error: unavailable };
      }
      const data = parseRoute(await response.json(), profile, input);
      return data ? { ok: true, data } : { ok: false, error: noRoute };
    } catch {
      return { ok: false, error: unavailable };
    }
  };
}

export const getRouteFromProvider = createRouteProvider(() => process.env.ORS_API_KEY);
