import type { Profile, Uuid } from "./types";

export function parseSessionProfile(row: unknown, expectedUserId: Uuid): Profile | null {
  if (!row || typeof row !== "object" || !("user_id" in row) || row.user_id !== expectedUserId) {
    return null;
  }

  if (!("role" in row) || !("station_id" in row)) return null;

  const { role, station_id: stationId } = row;
  if (role === "operator" && typeof stationId === "string" && stationId.length > 0) {
    return { userId: expectedUserId, role, stationId };
  }

  if ((role === "citizen" || role === "admin") && stationId === null) {
    return { userId: expectedUserId, role, stationId };
  }

  return null;
}
