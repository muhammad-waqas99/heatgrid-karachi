"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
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
        : camp.age + Math.max(0, Math.floor((clock - (camp.checkedAt ?? start)) / 60000)),
  }));
  const [issues, setIssues] = useState(demo.reports);
  const [events, setEvents] = useState(demo.events);
  const [destination, setDestination] = useState<Place>();
  const [workspace, setWorkspace] = useState<"Citizen" | "Operator" | "Admin">();
  return {
    camps,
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

const PreviewContext = createContext<ReturnType<typeof usePreviewState> | null>(null);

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
