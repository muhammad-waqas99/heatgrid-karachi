import type { PlanningZone } from "../database.types";
import type { Coordinates, PublicStation, Timestamp } from "../types";
import { getEligibleResources } from "./freshness";
import { distanceBetween } from "./geo";

export type CoverageClass = "good" | "limited" | "shortage";

export interface CoverageCell {
  zone: PlanningZone;
  classification: CoverageClass;
  gap: 0 | 50 | 100;
  nearestM: number | null;
  bounds: [[number, number], [number, number]];
}

function nearestDistance(origin: Coordinates, stations: readonly PublicStation[]) {
  if (!stations.length) return null;
  return stations.reduce((nearest, station) => Math.min(nearest, distanceBetween(origin, station)), Infinity);
}

export function getCoverage(zones: readonly PlanningZone[], stations: readonly PublicStation[], lastSyncedAt: Timestamp | null, nowMs: number) {
  const eligibleWater = stations.filter((station) => getEligibleResources(station, lastSyncedAt, nowMs).includes("water"));
  const cells = zones.map((zone): CoverageCell => {
    const { centerLat: lat, centerLng: lng } = zone;
    const nearestM = nearestDistance({ lat, lng }, eligibleWater);
    const gap = nearestM === null || nearestM > 1000 ? 100 : nearestM > 500 ? 50 : 0;
    const classification = gap === 100 ? "shortage" : gap === 50 ? "limited" : "good";
    const halfLat = 250 / (6371000 * Math.PI / 180);
    const halfLng = halfLat / Math.cos(lat * Math.PI / 180);
    return {
      zone, classification, gap, nearestM,
      bounds: [[lat - halfLat, lng - halfLng], [lat + halfLat, lng + halfLng]],
    };
  });

  const candidates = cells.flatMap(({ zone, gap }) => {
    const { id, siteName, siteLat, siteLng, eligible, pop, activity, demand } = zone;
    if (!gap || !eligible || !siteName || siteLat === null || siteLng === null
      || ![siteLat, siteLng].every(Number.isFinite)
      || ![pop, activity, demand].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) return [];
    const contributions = { population: pop * 0.30, gap: gap * 0.30, activity: activity * 0.20, demand: demand * 0.20 };
    const score = Object.values(contributions).reduce((total, points) => total + points, 0);
    const nearestM = nearestDistance({ lat: siteLat, lng: siteLng }, eligibleWater);
    return [{ id, siteName, lat: siteLat, lng: siteLng, nearestM, score, contributions }];
  }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  return { cells, candidates };
}
