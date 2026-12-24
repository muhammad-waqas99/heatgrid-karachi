"use client";

import { useMemo, useSyncExternalStore } from "react";
import { cityUnavailable, getCityLayers, getOwnActivity, listenForCityChanges, listenForPublicCityChanges } from "@/lib/city";
import type { Result } from "@/lib/errors";
import type { CitizenActivity } from "@/lib/queries";
import type { CityLayerFilters } from "@/lib/rpc";
import type { CityLayers } from "@/lib/types";
import { useReliefData, type DataState, type UseReliefDataResult } from "./useReliefData";
import { useSession } from "./useSession";

export interface UseCityDataOptions {
  filters?: CityLayerFilters;
  includeOwnActivity?: boolean;
}

export interface UseCityDataResult extends UseReliefDataResult {
  publicLayers: DataState<CityLayers>;
  ownActivity: DataState<CitizenActivity> | null;
}

export type UseCityData = (options?: UseCityDataOptions) => UseCityDataResult;

type Read<Data> = (signal: AbortSignal) => Promise<Result<Data>>;
type Subscribe = (listener: () => void) => () => void;

function createCityRead<Data>(read: Read<Data> | null, onChange: Subscribe) {
  const initial: DataState<Data> = { status: "loading", data: null, error: null };
  let snapshot: DataState<Data> = initial;
  let request: { controller: AbortController; pending: Promise<void> } | undefined;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  async function refresh(replace = false) {
    if (!read || !listeners.size || !navigator.onLine) return;
    if (request && !replace) return request.pending;
    request?.controller.abort();

    const controller = new AbortController();
    const pending = read(controller.signal)
      .catch((): Result<Data> => ({ ok: false, error: cityUnavailable }))
      .then((result) => {
        if (controller.signal.aborted) return;
        request = undefined;
        snapshot = result.ok
          ? { status: "ready", data: result.data, error: null }
          : { status: "error", data: snapshot.data, error: result.error };
        listeners.forEach((listener) => listener());
      });

    request = { controller, pending };
    return pending;
  }

  function start() {
    if (!read) return;
    let invalidation: ReturnType<typeof setTimeout> | undefined;
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const unsubscribe = onChange(() => {
      if (invalidation) return;
      invalidation = setTimeout(() => {
        invalidation = undefined;
        void refresh(true);
      }, 250);
    });
    const poll = setInterval(refreshVisible, 15_000);

    window.addEventListener("focus", refreshVisible);
    window.addEventListener("online", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    void refresh();

    return () => {
      unsubscribe();
      clearTimeout(invalidation);
      clearInterval(poll);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
      request?.controller.abort();
      request = undefined;
      snapshot = initial;
    };
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) stop = start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop?.();
      };
    },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    refresh: () => refresh(true),
  };
}

export function useCityData(options?: UseCityDataOptions): UseCityDataResult {
  const relief = useReliefData();
  const { session } = useSession();
  const filtersKey = JSON.stringify(options?.filters ?? {});
  const citizenId = session.status === "authenticated" && session.profile.role === "citizen" && options?.includeOwnActivity
    ? session.profile.userId
    : null;

  const publicStore = useMemo(() => {
    const filters: CityLayerFilters = JSON.parse(filtersKey);
    return createCityRead((signal) => getCityLayers(filters, signal), listenForPublicCityChanges);
  }, [filtersKey]);

  const ownStore = useMemo(() => createCityRead<CitizenActivity>(
    citizenId ? (signal) => getOwnActivity(signal, citizenId) : null,
    listenForCityChanges,
  ), [citizenId]);

  const publicLayers = useSyncExternalStore(publicStore.subscribe, publicStore.getSnapshot, publicStore.getServerSnapshot);
  const ownActivity = useSyncExternalStore(ownStore.subscribe, ownStore.getSnapshot, ownStore.getServerSnapshot);

  return {
    ...relief,
    publicLayers,
    ownActivity: citizenId ? ownActivity : null,
    async refresh() {
      await Promise.all([relief.refresh(), publicStore.refresh(), ownStore.refresh()]);
    },
  };
}
