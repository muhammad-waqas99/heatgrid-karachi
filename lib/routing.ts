import type { Result } from "./errors";
import type { RoutingQueries } from "./queries";
import type { RouteResponse } from "./types";

const unavailable: Result<never> = {
  ok: false,
  error: {
    code: "provider_unavailable",
    status: 503,
    message: "Live routing is unavailable. Try the sample trip.",
  },
};

// Short-lived, in-memory only. Never persist location searches in browser storage.
const routes = new Map<string, { expires: number; data: RouteResponse }>();
export const getTripRoute: RoutingQueries["getRoute"] = async (request, signal) => {
  const key = JSON.stringify([request.mode, request.from, request.via, request.to]);
  const hit = routes.get(key);
  if (hit && hit.expires > Date.now()) return { ok: true, data: hit.data };
  try {
    const response = await fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(9000)]) : AbortSignal.timeout(9000),
    });
    if (response.ok) {
      const data: RouteResponse = await response.json();
      if (!signal?.aborted) {
        for (const [id, entry] of routes)
          if (entry.expires <= Date.now() || routes.size >= 48) routes.delete(id);
        routes.set(key, { data, expires: Date.now() + 180000 });
      }
      return { ok: true, data };
    }
    switch (response.status) {
      case 400:
        return {
          ok: false,
          error: { code: "invalid_input", status: 400, message: "Choose two different pins in Karachi." },
        };
      case 422:
        return {
          ok: false,
          error: { code: "no_route", status: 422, message: "No route found between those pins." },
        };
      case 429:
        return {
          ok: false,
          error: { code: "rate_limited", status: 429, message: "Routing is busy. Try again shortly." },
        };
      default:
        return unavailable;
    }
  } catch {
    return unavailable;
  }
};
