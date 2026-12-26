import type { DatabaseRows } from "./database.types";
import { getCleanupRelief } from "./engine/cleanupRelief";
import type { ContractError, Result } from "./errors";
import type { AccountQueries, AdminCommunitySnapshot, AdminQueries, PublicQueries } from "./queries";
import { getRelief } from "./relief";
import type { CityLayerFilters, CityMutations } from "./rpc";
import { parseSessionProfile } from "./session-profile";
import { getSupabaseBrowserClient, type HeatGridClient } from "./supabase";
import {
  cleanupStatuses,
  publicReportStatuses,
  reportCategories,
  reportSeverities,
  reportStatuses,
} from "./types";
import type { AccountRole, CityLayers, CleanupStatus, Profile, PublicCleanupEvent, ReportStatus } from "./types";
import { isValidUuid, isValidVersion, normalizeCleanupCreation, normalizeReportSubmission, normalizeRequiredText } from "./validation";

const reportColumns = "id,reporter_id,category,severity,description,lat,lng,public_lat,public_lng,status,station_id,version,is_demo,created_at,updated_at";
const membershipColumns = "event_id,state,joined_at,updated_at";
const eventColumns = "id,report_id,organizer_id,title,venue,lat,lng,starts_at,ends_at,capacity,status,summary,version,is_demo,created_at,updated_at";

export const cityUnavailable = {
  code: "provider_unavailable", status: 503, message: "City data is temporarily unavailable.",
} satisfies ContractError;
const invalidInput = {
  code: "invalid_input", status: 400, message: "Check the report fields and choose a pin inside the Karachi demo area.",
} satisfies ContractError;
const unauthenticated = {
  code: "unauthenticated", status: 401, message: "Sign in to continue.",
} satisfies ContractError;
const forbidden = {
  code: "forbidden", status: 403, message: "This action is unavailable for your account.",
} satisfies ContractError;

const cityChanges = new EventTarget();

export function listenForCityChanges(listener: () => void) {
  cityChanges.addEventListener("change", listener);
  return () => cityChanges.removeEventListener("change", listener);
}

function notifyCityChange() {
  cityChanges.dispatchEvent(new Event("change"));
}

let publicFeedSubscribers = 0;
let releasePublicFeed: (() => Promise<unknown>) | null = null;
let closingPublicFeed = false;

function connectPublicCityFeed() {
  if (!publicFeedSubscribers || releasePublicFeed || closingPublicFeed) return;
  const client = getSupabaseBrowserClient();
  if (!client) return;

  const channel = client.channel("heatgrid-public-city")
    .on("broadcast", { event: "city_layers_changed" }, notifyCityChange)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") notifyCityChange();
    });

  releasePublicFeed = () => client.removeChannel(channel);
}

export function listenForPublicCityChanges(listener: () => void) {
  const unsubscribe = listenForCityChanges(listener);
  publicFeedSubscribers += 1;
  connectPublicCityFeed();

  return () => {
    unsubscribe();
    publicFeedSubscribers -= 1;
    if (publicFeedSubscribers || !releasePublicFeed) return;

    const close = releasePublicFeed;
    releasePublicFeed = null;
    closingPublicFeed = true;
    void close().catch(() => undefined).finally(() => {
      closingPublicFeed = false;
      connectPublicCityFeed();
    });
  };
}

function requestSignal(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(8_000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function mapReport(row: DatabaseRows["waste_reports"]) {
  const {
    reporter_id: reporterId, public_lat: publicLat, public_lng: publicLng, station_id: stationId,
    is_demo: isDemo, created_at: createdAt, updated_at: updatedAt, ...report
  } = row;
  return { ...report, reporterId, publicLat, publicLng, stationId, isDemo, createdAt, updatedAt };
}

function mapEvent(row: DatabaseRows["cleanup_events"]) {
  const {
    report_id: reportId, organizer_id: organizerId, starts_at: startsAt, ends_at: endsAt,
    is_demo: isDemo, created_at: createdAt, updated_at: updatedAt, ...event
  } = row;
  return { ...event, reportId, organizerId, startsAt, endsAt, isDemo, createdAt, updatedAt };
}

function reportError(code?: string): ContractError {
  switch (code) {
    case "PT400": return invalidInput;
    case "PT401":
    case "PGRST301": return unauthenticated;
    case "42501":
    case "PT403": return forbidden;
    case "PT404": return { code: "not_found", status: 404, message: "Report not found." };
    case "PT409": return { code: "conflict", status: 409, message: "Refresh the report before retrying." };
    case "PT429": return { code: "rate_limited", status: 429, message: "Too many requests. Try again shortly." };
    default: return cityUnavailable;
  }
}

async function checkAccess(requiredRoles: readonly AccountRole[], signal?: AbortSignal): Promise<Result<{
  client: HeatGridClient;
  profile: Profile;
}>> {
  const client = getSupabaseBrowserClient();
  if (!client || signal?.aborted) return { ok: false, error: cityUnavailable };

  try {
    const { data: { session }, error } = await client.auth.getSession();
    if (error) return { ok: false, error: reportError(error.code) };
    if (!session) return { ok: false, error: unauthenticated };

    const { data: row, error: queryError } = await client.from("profiles").select("user_id,role,station_id")
      .eq("user_id", session.user.id).abortSignal(requestSignal(signal)).maybeSingle();
    if (queryError) return { ok: false, error: reportError(queryError.code) };

    const profile = parseSessionProfile(row, session.user.id);
    if (!profile || !requiredRoles.includes(profile.role)) return { ok: false, error: forbidden };
    return { ok: true, data: { client, profile } };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
}

export async function getCityLayers(filters: CityLayerFilters = {}, signal?: AbortSignal): Promise<Result<CityLayers>> {
  const { reportId, cleanupId, reportCategory, reportSeverity, reportStatuses: includedReports, cleanupStatuses: includedEvents } = filters;
  if ((reportId !== undefined && !isValidUuid(reportId)) || (cleanupId !== undefined && !isValidUuid(cleanupId))
    || (reportCategory !== undefined && !reportCategories.includes(reportCategory))
    || (reportSeverity !== undefined && !reportSeverities.includes(reportSeverity))
    || includedReports?.some((status) => !publicReportStatuses.includes(status))
    || includedEvents?.some((status) => !cleanupStatuses.includes(status))) {
    return { ok: false, error: invalidInput };
  }

  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: cityUnavailable };

  try {
    const { data, error } = await client.rpc("get_city_layers", {
      report_id: reportId,
      cleanup_id: cleanupId,
      report_category: reportCategory,
      report_severity: reportSeverity,
      report_statuses: includedReports,
      cleanup_statuses: includedEvents,
    }).abortSignal(requestSignal(signal));
    if (error || !data) return { ok: false, error: reportError(error?.code) };
    return { ok: true, data };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
}

export const getPublicReport: PublicQueries["getPublicReport"] = async (id) => {
  const result = await getCityLayers({ reportId: id, cleanupStatuses: [] });
  return result.ok ? { ok: true, data: result.data.reports[0] ?? null } : result;
};

export const getPrivateReport: AccountQueries["getPrivateReport"] = async (id) => {
  if (!isValidUuid(id)) return { ok: false, error: invalidInput };
  const access = await checkAccess(["citizen", "admin"]);
  if (!access.ok) return access;
  const { client, profile } = access.data;

  try {
    const query = client.from("waste_reports").select(reportColumns).eq("id", id);
    if (profile.role === "citizen") query.eq("reporter_id", profile.userId);
    const { data, error } = await query.abortSignal(requestSignal()).maybeSingle();
    if (error) return { ok: false, error: reportError(error.code) };
    return { ok: true, data: data ? mapReport(data) : null };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};

export async function getOwnActivity(signal?: AbortSignal, expectedUserId?: string): ReturnType<AccountQueries["getOwnActivity"]> {
  const access = await checkAccess(["citizen"], signal);
  if (!access.ok) return access;
  const { client, profile } = access.data;
  if (expectedUserId && profile.userId !== expectedUserId) return { ok: false, error: unauthenticated };

  try {
    const scopeSignal = requestSignal(signal);
    const [reports, members] = await Promise.all([
      client.from("waste_reports").select(reportColumns).eq("reporter_id", profile.userId)
        .order("created_at", { ascending: false }).order("id").abortSignal(scopeSignal),
      client.from("cleanup_participants").select(membershipColumns).eq("user_id", profile.userId)
        .order("updated_at", { ascending: false }).order("event_id").abortSignal(scopeSignal),
    ]);
    if (reports.error || members.error || !reports.data || !members.data) {
      return { ok: false, error: reportError(reports.error?.code ?? members.error?.code) };
    }

    const ownReports = reports.data.map(mapReport);
    if (members.data.length === 0) return { ok: true, data: { reports: ownReports, memberships: [] } };

    const layers = await getCityLayers({ reportStatuses: [], cleanupStatuses }, signal);
    if (!layers.ok) return layers;

    const eventsById = new Map(layers.data.cleanups.map((event) => [event.id, event]));
    const memberships = members.data.flatMap(({ event_id: eventId, state, joined_at: joinedAt, updated_at: updatedAt }) => {
      const event = eventsById.get(eventId);
      return event ? [{ eventId, state, joinedAt, updatedAt, event }] : [];
    });
    return { ok: true, data: { reports: ownReports, memberships } };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
}

type CommunityPanels = {
  [Key in keyof AdminCommunitySnapshot]: Result<AdminCommunitySnapshot[Key]>;
};

export async function getCommunityPanels(status?: ReportStatus): Promise<CommunityPanels> {
  const failed = (error: ContractError): CommunityPanels => ({
    reports: { ok: false, error },
    cleanups: { ok: false, error },
  });
  if (status !== undefined && !reportStatuses.includes(status)) return failed(invalidInput);
  const access = await checkAccess(["admin"]);
  if (!access.ok) return failed(access.error);
  const { client } = access.data;

  try {
    const signal = requestSignal();
    const reportsQuery = client.from("waste_reports").select(reportColumns)
      .order("created_at", { ascending: false }).order("id").abortSignal(signal);
    if (status) reportsQuery.eq("status", status);

    const [reports, events] = await Promise.allSettled([
      reportsQuery,
      client.from("cleanup_events").select(eventColumns).order("starts_at").order("id").abortSignal(signal),
    ]);
    return {
      reports: reports.status === "fulfilled" && !reports.value.error && reports.value.data
        ? { ok: true, data: reports.value.data.map(mapReport) }
        : { ok: false, error: reports.status === "fulfilled" ? reportError(reports.value.error?.code) : cityUnavailable },
      cleanups: events.status === "fulfilled" && !events.value.error && events.value.data
        ? { ok: true, data: events.value.data.map(mapEvent) }
        : { ok: false, error: events.status === "fulfilled" ? reportError(events.value.error?.code) : cityUnavailable },
    };
  } catch {
    return failed(cityUnavailable);
  }
}

export const getCommunity: AdminQueries["getCommunity"] = async (status) => {
  const { reports, cleanups } = await getCommunityPanels(status);
  if (!reports.ok) return reports;
  if (!cleanups.ok) return cleanups;
  return { ok: true, data: { reports: reports.data, cleanups: cleanups.data } };
};

export const submitReport: CityMutations["submitReport"] = async (input) => {
  const request = normalizeReportSubmission(input);
  if (!request) return { ok: false, error: invalidInput };
  const access = await checkAccess(["citizen"]);
  if (!access.ok) return access;

  try {
    const { id, category, severity, description, lat, lng, stationId } = request;
    const args = { id, category, severity, description, lat, lng, station_id: stationId };
    const {data,error}=await (input.landmark ? access.data.client.rpc("submit_civic_report",{...args,landmark:input.landmark}) : access.data.client.rpc("submit_report",args)).abortSignal(requestSignal()).single();

    if (error || !data) return { ok: false, error: reportError(error?.code) };
    notifyCityChange();
    return { ok: true, data: mapReport(data) };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};

export const reviewReport: CityMutations["reviewReport"] = async ({ id, expectedVersion, action }) => {
  if (!isValidUuid(id) || !isValidVersion(expectedVersion) || (action !== "verify" && action !== "reject")) {
    return { ok: false, error: invalidInput };
  }
  const access = await checkAccess(["admin"]);
  if (!access.ok) return access;

  try {
    const { data, error } = await access.data.client.rpc("review_report", {
      id, expected_version: expectedVersion, action,
    }).abortSignal(requestSignal()).single();

    if (error || !data) return { ok: false, error: reportError(error?.code) };
    notifyCityChange();
    return { ok: true, data };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};

export async function getCleanups(status?: CleanupStatus): Promise<Result<readonly PublicCleanupEvent[]>> {
  const result = await getCityLayers({ reportStatuses: [], cleanupStatuses: status ? [status] : undefined });
  return result.ok ? { ok: true, data: result.data.cleanups } : result;
}

export const getCleanup: PublicQueries["getCleanup"] = async (id) => {
  const [layers, relief] = await Promise.all([
    getCityLayers({ cleanupId: id, reportStatuses: [] }),
    getRelief(),
  ]);

  if (!layers.ok) return layers;
  const event = layers.data.cleanups[0];
  if (!event) return { ok: true, data: null };

  const nearbyRelief = relief.ok ? getCleanupRelief(relief.data.stations, event, relief.data.asOf) : [];
  return { ok: true, data: { event, nearbyRelief } };
};

const cleanupInvalid = {
  code: "invalid_input", status: 400, message: "Check the cleanup details, venue and dates.",
} satisfies ContractError;

function cleanupError(code?: string): ContractError {
  switch (code) {
    case "PT400": return cleanupInvalid;
    case "PT404": return { code: "not_found", status: 404, message: "Cleanup or linked report not found." };
    case "PT409":
    case "40001": return { code: "conflict", status: 409, message: "The cleanup state or available slots changed. Refresh before retrying." };
    default: return reportError(code);
  }
}

export const createCleanup: CityMutations["createCleanup"] = async (input) => {
  const request = normalizeCleanupCreation(input);
  if (!request) return { ok: false, error: cleanupInvalid };
  const access = await checkAccess(["admin"]);
  if (!access.ok) return access;

  try {
    const { id, reportId, expectedReportVersion, title, venue, lat, lng, startsAt, endsAt, capacity } = request;
    const { data, error } = await access.data.client.rpc("create_cleanup", {
      id, report_id: reportId, expected_report_version: expectedReportVersion,
      title, venue, lat, lng, starts_at: startsAt, ends_at: endsAt, capacity,
    }).abortSignal(requestSignal());
    if (error || !data) return { ok: false, error: cleanupError(error?.code) };

    notifyCityChange();
    return { ok: true, data: { event: mapEvent(data.event), report: mapReport(data.report) } };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};

export const setParticipation: CityMutations["setParticipation"] = async ({ eventId, action }) => {
  if (!isValidUuid(eventId) || (action !== "join" && action !== "leave")) return { ok: false, error: cleanupInvalid };
  const access = await checkAccess(["citizen"]);
  if (!access.ok) return access;

  try {
    const { data, error } = await access.data.client.rpc("set_participation", {
      event_id: eventId, action,
    }).abortSignal(requestSignal()).single();
    if (error || !data) {
      if (error?.code === "PT409") notifyCityChange();
      return { ok: false, error: cleanupError(error?.code) };
    }

    notifyCityChange();
    return { ok: true, data: { state: data.state, joinedCount: data.joined_count } };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};

export const manageCleanup: CityMutations["manageCleanup"] = async ({ id, expectedVersion, action, summary }) => {
  const completionSummary = action === "complete" ? normalizeRequiredText(summary, 500) : null;
  if (!isValidUuid(id) || !isValidVersion(expectedVersion)
    || (action !== "cancel" && action !== "complete")
    || (action === "cancel" && summary !== undefined) || (action === "complete" && !completionSummary)) {
    return { ok: false, error: cleanupInvalid };
  }
  const access = await checkAccess(["admin"]);
  if (!access.ok) return access;

  try {
    const identity = { id, expected_version: expectedVersion };
    const args = completionSummary
      ? { ...identity, action: "complete" as const, summary: completionSummary }
      : { ...identity, action: "cancel" as const };
    const { data, error } = await access.data.client.rpc("manage_cleanup", args).abortSignal(requestSignal());
    if (error || !data) return { ok: false, error: cleanupError(error?.code) };

    notifyCityChange();
    return { ok: true, data: { event: mapEvent(data.event), report: mapReport(data.report) } };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};

export const getCleanupRoster: AdminQueries["getCleanupRoster"] = async (eventId) => {
  if (!isValidUuid(eventId)) return { ok: false, error: cleanupInvalid };
  const access = await checkAccess(["admin"]);
  if (!access.ok) return access;

  try {
    const { data, error } = await access.data.client.from("cleanup_participants")
      .select("event_id,user_id,state,joined_at,updated_at").eq("event_id", eventId)
      .order("joined_at").order("user_id").abortSignal(requestSignal());
    if (error || !data) return { ok: false, error: cleanupError(error?.code) };

    return {
      ok: true,
      data: data.map(({ event_id, user_id: userId, state, joined_at: joinedAt, updated_at: updatedAt }) => ({
        eventId: event_id, userId, state, joinedAt, updatedAt,
      })),
    };
  } catch {
    return { ok: false, error: cityUnavailable };
  }
};
