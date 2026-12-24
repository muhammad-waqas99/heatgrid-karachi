"use client";

import { useSyncExternalStore } from "react";
import { hasRecentReliefSync } from "@/lib/engine/freshness";
import type { ContractError } from "@/lib/errors";
import { confirmStation, getRelief, getWeather } from "@/lib/relief";
import { createReliefStore } from "@/lib/relief-store";
import type { ReliefMutations } from "@/lib/rpc";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import type { ReliefSnapshot, Timestamp, WeatherSnapshot } from "@/lib/types";

export type DataState<Data> =
  | { status: "loading"; data: null; error: null }
  | { status: "ready"; data: Data; error: null }
  | { status: "error"; data: Data | null; error: ContractError };

export interface DataSync {
  connection: "connecting" | "connected" | "polling" | "offline";
  lastSyncedAt: Timestamp | null;
  isRefreshing: boolean;
}

export interface UseReliefDataResult {
  relief: DataState<ReliefSnapshot>;
  weather: DataState<WeatherSnapshot>;
  sync: DataSync;
  refresh(): Promise<void>;
}

export interface LiveReliefData extends UseReliefDataResult, ReliefMutations {
  nowMs: number;
  suggestionsAvailable: boolean;
}

export type UseReliefData = () => UseReliefDataResult;

let channelSequence = 0;

const store = createReliefStore({
  getRelief,
  getWeather,
  connect(onStatus, onChange) {
    const client = getSupabaseBrowserClient();
    if (!client) return null;

    const channel = client.channel(`heatgrid-stations-${++channelSequence}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "stations" }, onChange)
      .subscribe((status) => {
        onStatus(status === "SUBSCRIBED" ? "connected" : "polling");
      });
    return () => { void client.removeChannel(channel); };
  },
}, {
  online: () => navigator.onLine,
  visible: () => document.visibilityState === "visible",
  listen(onNetworkChange, onFocus) {
    window.addEventListener("online", onNetworkChange);
    window.addEventListener("offline", onNetworkChange);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      window.removeEventListener("online", onNetworkChange);
      window.removeEventListener("offline", onNetworkChange);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  },
});

const saveConfirmation: ReliefMutations["confirmStation"] = async (request) => {
  const result = await confirmStation(request);
  if (result.ok || result.error.code === "conflict") void store.refreshStations(true);
  return result;
};

export function useReliefData(): LiveReliefData {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);

  return {
    ...snapshot,
    refresh: store.refresh,
    confirmStation: saveConfirmation,
    suggestionsAvailable: hasRecentReliefSync(snapshot.sync.lastSyncedAt, snapshot.nowMs),
  };
}
