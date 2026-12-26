import { freshMinutes, staleMinutes } from "./stations";
import type { PublicStation, StationFreshness, Timestamp } from "../types";

const minuteMs = 60_000;
const snapshotMaxAgeMs = 2 * minuteMs;

export type ReliefResource = "water" | "shade";

function elapsedMs(timestamp: Timestamp | null, nowMs: number): number | null {
  if (timestamp === null) return null;
  const elapsed = nowMs - Date.parse(timestamp);
  return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null;
}

export function getStationFreshness(checkedAt: Timestamp | null, nowMs = Date.now()): StationFreshness {
  const elapsed = elapsedMs(checkedAt, nowMs);
  if (elapsed === null) return { state: "unconfirmed", ageMinutes: null };

  const ageMinutes = elapsed / minuteMs;
  if (ageMinutes < freshMinutes) return { state: "confirmed", ageMinutes };
  if (ageMinutes < staleMinutes) return { state: "aging", ageMinutes };
  return { state: "stale", ageMinutes };
}

export function hasRecentReliefSync(lastSyncedAt: Timestamp | null, nowMs = Date.now()): boolean {
  const elapsed = elapsedMs(lastSyncedAt, nowMs);
  return elapsed !== null && elapsed <= snapshotMaxAgeMs;
}

type StationAvailability = Pick<PublicStation, "status" | "water" | "shade" | "cooling" | "checkedAt">;

export function getEligibleResources(
  station: StationAvailability,
  lastSyncedAt: Timestamp | null,
  nowMs = Date.now(),
): ReliefResource[] {
  if (station.status !== "open" || !hasRecentReliefSync(lastSyncedAt, nowMs)) return [];
  if (getStationFreshness(station.checkedAt, nowMs).state !== "confirmed") return [];

  const resources: ReliefResource[] = [];
  if (station.water === true) resources.push("water");
  if (station.shade === true || station.cooling === true) resources.push("shade");
  return resources;
}
