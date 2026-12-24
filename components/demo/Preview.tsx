"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { UseCityDataResult } from "@/hooks/useCityData";
import type { UseSessionResult } from "@/hooks/useSession";
import type { DataState } from "@/hooks/useReliefData";
import type { AdminCommunitySnapshot } from "@/lib/queries";
import { createPreview, type Place } from "./fixtures";

function usePreviewState(startedAt: number) {
  const [start] = useState(startedAt);
  const [clock, setClock] = useState(start);
  const [demo] = useState(() => createPreview(start));
  const [records, setCamps] = useState(demo.stations);
  useEffect(() => {
    const refresh = () => setClock(Date.now());
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const camps = records.map((camp) => ({
    ...camp,
    age:
      camp.age === null
        ? null
        : camp.age +
          Math.max(
            0,
            Math.floor(
              (clock -
                (camp.source === "operator" && camp.age === 0
                  ? (camp.checkedAt ?? start)
                  : start)) /
                60000,
            ),
          ),
  }));
  const [issues, setIssues] = useState(demo.reports);
  const [events, setEvents] = useState(demo.events);
  const [destination, setDestination] = useState<Place>();
  const [workspace, setWorkspace] = useState<"Citizen" | "Operator" | "Admin">();
  return {
    camps,
    publicReports: issues.filter((issue) =>
      ["Verified", "Scheduled", "Resolved"].includes(issue.status),
    ),
    assignedId: demo.assignedId,
    weather: demo.weather,
    clock,
    setCamps,
    issues,
    setIssues,
    events,
    setEvents,
    destination,
    setDestination,
    workspace,
    setWorkspace,
  };
}

export const liveMode = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

export interface LiveWorkspace {
  auth: UseSessionResult;
  data: UseCityDataResult;
  admin: DataState<AdminCommunitySnapshot["reports"]>;
  adminCleanups: DataState<AdminCommunitySnapshot["cleanups"]>;
  refresh: () => Promise<void>;
}

type WorkspaceContext = Omit<ReturnType<typeof usePreviewState>, "weather" | "assignedId"> & {
  live?: LiveWorkspace;
  assignedId?: string;
  weather: ReturnType<typeof usePreviewState>["weather"] | null;
};

export const PreviewContext = createContext<WorkspaceContext | null>(null);

export function PreviewProvider({
  children,
  startedAt,
}: {
  children: ReactNode;
  startedAt: number;
}) {
  const preview = usePreviewState(startedAt);
  return <PreviewContext.Provider value={preview}>{children}</PreviewContext.Provider>;
}

export function usePreview() {
  const preview = useContext(PreviewContext);
  if (!preview) throw new Error("PreviewProvider is required");
  return preview;
}
