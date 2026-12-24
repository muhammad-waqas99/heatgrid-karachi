import type { SubmitReportRequest } from "./rpc";
import { reportCategories, reportSeverities } from "./types";
import type { Coordinates } from "./types";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function isValidVersion(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;
}

export function isInKarachiDemoArea({ lat, lng }: Coordinates): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 24.70 && lat <= 25.20 && lng >= 66.85 && lng <= 67.35;
}

export function normalizeReportSubmission(request: SubmitReportRequest): SubmitReportRequest | null {
  const { id, category, severity, lat, lng, stationId } = request;
  const description = typeof request.description === "string" ? request.description.trim() : "";

  if (!isValidUuid(id) || !reportCategories.includes(category) || !reportSeverities.includes(severity)
    || !description || description.includes("\0") || Array.from(description).length > 500
    || !isInKarachiDemoArea({ lat, lng }) || (stationId !== undefined && !isValidUuid(stationId))) {
    return null;
  }

  return { id, category, severity, description, lat, lng, ...(stationId ? { stationId } : {}) };
}
