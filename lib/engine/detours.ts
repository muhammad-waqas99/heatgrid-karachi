import type { RouteResponse } from "../types";
export function compareDetour(base: RouteResponse, via: RouteResponse) {
  const extraM = via.distanceM - base.distanceM;
  return {
    extraM,
    extraS: via.durationS - base.durationS,
    percent: base.distanceM > 0 ? (100 * extraM) / base.distanceM : null,
  };
}
export function rankDetours<
  T extends { extraM: number; extraS: number; age?: number; route?: RouteResponse; id?: string },
>(items: T[]) {
  return [...items].sort(
    (a, b) =>
      a.extraM - b.extraM ||
      a.extraS - b.extraS ||
      (a.route?.waypoint?.offsetM ?? Infinity) - (b.route?.waypoint?.offsetM ?? Infinity) ||
      (a.age ?? Infinity) - (b.age ?? Infinity) ||
      imbalance(a.route) - imbalance(b.route) ||
      (a.id ?? "").localeCompare(b.id ?? ""),
  );
}

function imbalance(route?: RouteResponse) {
  const legs = route?.waypoint?.legs;
  return legs ? Math.abs(legs[0].distanceM - legs[1].distanceM) : Infinity;
}
