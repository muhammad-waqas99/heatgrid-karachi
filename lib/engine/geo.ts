import type { Coordinates, NearbyReliefPoint, PublicStation, Timestamp } from "../types";
import { getEligibleResources, getStationFreshness } from "./freshness";

const radians = Math.PI / 180;
const earthRadiusM = 6_371_000;

export function distanceBetween(a: Coordinates, b: Coordinates): number {
  const deltaLat = (b.lat - a.lat) * radians;
  const deltaLng = (b.lng - a.lng) * radians;
  const haversine = Math.sin(deltaLat / 2) ** 2
    + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(deltaLng / 2) ** 2;
  return 2 * earthRadiusM * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export function getNearbyRelief(
  stations: readonly PublicStation[],
  origin: Coordinates,
  lastSyncedAt: Timestamp | null,
  nowMs = Date.now(),
): NearbyReliefPoint[] {
  const points: NearbyReliefPoint[] = [];

  for (const station of stations) {
    const eligibleFor = getEligibleResources(station, lastSyncedAt, nowMs);
    if (eligibleFor.length === 0) continue;

    const { ageMinutes } = getStationFreshness(station.checkedAt, nowMs);
    if (ageMinutes === null) continue;

    points.push({
      station,
      distanceM: distanceBetween(origin, station),
      freshness: { state: "confirmed", ageMinutes },
      eligibleFor,
    });
  }

  return points.sort((a, b) => a.distanceM - b.distanceM || a.station.id.localeCompare(b.station.id));
}
