import type { Result } from "./errors";
import type { RoutingQueries } from "./queries";
import type { RouteResponse } from "./types";

const unavailable: Result<never> = {
  ok: false,
  error: { code: "provider_unavailable", status: 503, message: "Live routing is unavailable. Try the sample trip." },
};

export const getTripRoute: RoutingQueries["getRoute"] = async (request) => {
  try {
    const response = await fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) {
      const data: RouteResponse = await response.json();
      return { ok: true, data };
    }
    switch (response.status) {
      case 400: return { ok: false, error: { code: "invalid_input", status: 400, message: "Choose two different pins in Karachi." } };
      case 422: return { ok: false, error: { code: "no_route", status: 422, message: "No route found between those pins." } };
      case 429: return { ok: false, error: { code: "rate_limited", status: 429, message: "Routing is busy. Try again shortly." } };
      default: return unavailable;
    }
  } catch {
    return unavailable;
  }
};
