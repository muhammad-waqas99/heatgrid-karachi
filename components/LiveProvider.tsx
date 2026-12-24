"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useCityData } from "@/hooks/useCityData";
import type { DataState } from "@/hooks/useReliefData";
import { useReliefData } from "@/hooks/useReliefData";
import { useSession } from "@/hooks/useSession";
import type { Result } from "@/lib/errors";
import { getCommunityPanels, listenForPublicCityChanges } from "@/lib/city";
import type { PrivateWasteReport } from "@/lib/database.types";
import { getStationFreshness, hasRecentReliefSync } from "@/lib/engine/freshness";
import type { AdminCommunitySnapshot } from "@/lib/queries";
import {
  cleanupStatuses,
  publicReportStatuses,
  type PublicCleanupEvent,
  type PublicStation,
  type PublicWasteReport,
} from "@/lib/types";
import { PreviewContext } from "./demo/Preview";
import {
  reportLabels,
  titleCase,
  type Cleanup,
  type Place,
  type Report,
  type Station,
} from "./demo/fixtures";

const loadingAdmin = { status: "loading", data: null, error: null } as const;

function panelState<T>(result: Result<T>, previous?: DataState<T>): DataState<T> {
  if (result.ok) return { status: "ready", data: result.data, error: null };
  const canKeep = result.error.status !== 401 && result.error.status !== 403;
  return { status: "error", data: canKeep ? previous?.data ?? null : null, error: result.error };
}

const filters = { reportStatuses: publicReportStatuses, cleanupStatuses };

function useAdminRead(userId?: string) {
  const [snapshot, setSnapshot] = useState<{
    userId: string;
    reports: DataState<AdminCommunitySnapshot["reports"]>;
    cleanups: DataState<AdminCommunitySnapshot["cleanups"]>;
  }>();
  if (snapshot && snapshot.userId !== userId) setSnapshot(undefined);
  const sequence = useRef(0);
  const invalidate = useCallback(() => {
    sequence.current++;
  }, []);
  const refresh = useCallback(async () => {
    if (!userId || !navigator.onLine) return;
    const request = ++sequence.current;
    const result = await getCommunityPanels();
    if (request !== sequence.current) return;
    setSnapshot((previous) => {
      const current = previous?.userId === userId ? previous : undefined;
      return {
        userId,
        reports: panelState(result.reports, current?.reports),
        cleanups: panelState(result.cleanups, current?.cleanups),
      };
    });
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const stop = listenForPublicCityChanges(() => {
      clearTimeout(timer);
      timer = setTimeout(update, 250);
    });
    const poll = setInterval(update, 15000);
    window.addEventListener("focus", update);
    window.addEventListener("online", update);
    void refresh();
    return () => {
      invalidate();
      stop();
      clearInterval(poll);
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("online", update);
    };
  }, [userId, refresh, invalidate]);
  return {
    admin: userId && snapshot?.userId === userId ? snapshot.reports : loadingAdmin,
    adminCleanups: userId && snapshot?.userId === userId ? snapshot.cleanups : loadingAdmin,
    refreshAdmin: refresh,
  };
}

function toStation(item: PublicStation, now: number, synced: boolean): Station {
  const shade =
    item.shade === true || item.cooling === true
      ? true
      : item.shade === null || item.cooling === null
        ? null
        : false;
  const { ageMinutes } = getStationFreshness(item.checkedAt, now);
  return {
    id: item.id,
    name: item.name,
    area: item.area,
    point: [item.lat, item.lng],
    open: item.status === "open",
    water: item.water,
    shade,
    source: item.source,
    state: item.status,
    hours: item.hours,
    record: item,
    syncStale: !synced,
    age: ageMinutes === null ? null : Math.floor(ageMinutes),
    checkedAt: item.checkedAt ? Date.parse(item.checkedAt) : undefined,
  };
}

function toReport(item: PublicWasteReport | PrivateWasteReport, own = false): Report {
  return {
    id: item.id,
    name: reportLabels[item.category],
    area: "Karachi",
    point: [item.lat, item.lng],
    severity: titleCase(item.severity),
    status: titleCase(item.status),
    created: item.createdAt,
    updated: item.updatedAt,
    own,
    description: "description" in item ? item.description : "",
    version: "version" in item ? item.version : undefined,
    isDemo: item.isDemo,
  };
}

function toEvent(item: PublicCleanupEvent, joined: boolean, version?: number): Cleanup {
  return {
    id: item.id,
    report: item.reportId,
    name: item.title,
    area: item.venue,
    point: [item.lat, item.lng],
    start: item.startsAt,
    end: item.endsAt,
    capacity: item.capacity,
    count: item.joinedCount,
    joined,
    version,
    status: titleCase(item.status),
    summary: item.summary ?? undefined,
    isDemo: item.isDemo,
  };
}

function previewOnly() {
  throw new Error("Preview action called in live mode");
}

export function LiveProvider({ children, startedAt }: { children: ReactNode; startedAt: number }) {
  const auth = useSession();
  const data = useCityData({ filters, includeOwnActivity: true });
  const profile = auth.session.status === "authenticated" ? auth.session.profile : undefined;
  const { admin, adminCleanups, refreshAdmin } = useAdminRead(
    profile?.role === "admin" ? profile.userId : undefined,
  );
  const [destination, setDestination] = useState<Place>();
  const { nowMs } = useReliefData();
  const clock = nowMs || startedAt;
  const synced =
    hasRecentReliefSync(data.sync.lastSyncedAt, clock) && data.sync.connection !== "offline";
  const camps = (data.relief.data?.stations ?? []).map((item) => toStation(item, clock, synced));
  const publicReports = (data.publicLayers.data?.reports ?? []).map((item) => toReport(item));
  const own = data.ownActivity?.data;
  const privateReports =
    admin.data?.map((item) => toReport(item)) ??
    own?.reports.map((item) => toReport(item, true)) ??
    [];
  const privateIds = new Set(privateReports.map((item) => item.id));
  const memberships = new Set(
    own?.memberships.filter((item) => item.state === "joined").map((item) => item.eventId),
  );
  const versions = new Map(adminCleanups.data?.map((item) => [item.id, item.version]));
  const events = (data.publicLayers.data?.cleanups ?? []).map((item) =>
    toEvent(item, memberships.has(item.id), versions.get(item.id)),
  );
  const displayRole = profile && titleCase(profile.role);
  return (
    <PreviewContext.Provider
      value={{
        camps,
        publicReports,
        issues: [...privateReports, ...publicReports.filter((item) => !privateIds.has(item.id))],
        events,
        weather: data.weather.data,
        clock,
        assignedId: profile?.stationId ?? undefined,
        destination,
        setDestination,
        workspace: displayRole,
        setCamps: previewOnly,
        setIssues: previewOnly,
        setEvents: previewOnly,
        setWorkspace: previewOnly,
        live: {
          auth,
          data,
          admin,
          adminCleanups,
          refresh: async () => {
            await Promise.all([data.refresh(), refreshAdmin()]);
          },
        },
      }}
    >
      {children}
    </PreviewContext.Provider>
  );
}
