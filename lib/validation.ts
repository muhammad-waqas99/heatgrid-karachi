import type { CreateCleanupRequest, SubmitReportRequest } from "./rpc";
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

export function normalizeRequiredText(value: unknown, limit: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text && !text.includes("\0") && Array.from(text).length <= limit ? text : null;
}

export function normalizeCleanupCreation(request: CreateCleanupRequest): CreateCleanupRequest | null {
  const title = normalizeRequiredText(request.title, 100);
  const venue = normalizeRequiredText(request.venue, 200);
  const startsAt = Date.parse(request.startsAt);
  const endsAt = Date.parse(request.endsAt);
  const timestampWithOffset = /T.*(?:Z|[+-]\d{2}:\d{2})$/i;

  if (!isValidUuid(request.id) || !isValidUuid(request.reportId) || !isValidVersion(request.expectedReportVersion)
    || !title || !venue || !isInKarachiDemoArea(request)
    || !timestampWithOffset.test(request.startsAt) || !timestampWithOffset.test(request.endsAt)
    || !Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt
    || !isValidVersion(request.capacity)) {
    return null;
  }

  return { ...request, title, venue, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() };
}

export function normalizeReportSubmission(request: SubmitReportRequest): SubmitReportRequest | null {
  const { id, category, severity, lat, lng, stationId } = request;
  const description = normalizeRequiredText(request.description, 500);

  if (!isValidUuid(id) || !reportCategories.includes(category) || !reportSeverities.includes(severity)
    || !description
    || !isInKarachiDemoArea({ lat, lng }) || (stationId !== undefined && !isValidUuid(stationId))) {
    return null;
  }

  return { id, category, severity, description, lat, lng, ...(stationId ? { stationId } : {}) };
}
