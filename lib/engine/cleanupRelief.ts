import type { Coordinates, PublicStation, Timestamp } from "../types";
import { getNearbyRelief } from "./geo";

export function getCleanupRelief(
  stations: readonly PublicStation[],
  venue: Coordinates,
  lastSyncedAt: Timestamp | null,
  nowMs = Date.now(),
) {
  return getNearbyRelief(stations, venue, lastSyncedAt, nowMs)
    .filter(({ distanceM }) => distanceM <= 1_000)
    .slice(0, 3);
}
