import type { RouteResponse } from "../types";
export function compareDetour(base: RouteResponse, via: RouteResponse) {
  return { extraM: via.distanceM - base.distanceM, extraS: via.durationS - base.durationS };
}
export function rankDetours<T extends { extraM: number; extraS: number }>(items: T[]) {
  return [...items].sort((a, b) => a.extraM - b.extraM || a.extraS - b.extraS);
}
