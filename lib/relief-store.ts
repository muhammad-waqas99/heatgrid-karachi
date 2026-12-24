import type { DataState, DataSync } from "../hooks/useReliefData";
import { withWeatherAge } from "./engine/heatIndex";
import type { Result } from "./errors";
import type { ReliefSnapshot, WeatherSnapshot } from "./types";

type ChannelState = "connected" | "polling";

interface ReliefTransport {
  getRelief(signal: AbortSignal): Promise<Result<ReliefSnapshot>>;
  getWeather(signal: AbortSignal): Promise<Result<WeatherSnapshot>>;
  connect(onStatus: (status: ChannelState) => void, onChange: () => void): (() => void) | null;
}

interface ReliefHost {
  online(): boolean;
  visible(): boolean;
  listen(onNetworkChange: () => void, onFocus: () => void): () => void;
}

interface ReliefStoreSnapshot {
  relief: DataState<ReliefSnapshot>;
  weather: DataState<WeatherSnapshot>;
  sync: DataSync;
  nowMs: number;
}

const minuteMs = 60_000;
const weatherRefreshMs = 10 * minuteMs;
const initialSnapshot: ReliefStoreSnapshot = {
  relief: { status: "loading", data: null, error: null },
  weather: { status: "loading", data: null, error: null },
  sync: { connection: "connecting", lastSyncedAt: null, isRefreshing: false },
  nowMs: 0,
};

export function createReliefStore(transport: ReliefTransport, host: ReliefHost) {
  let snapshot = initialSnapshot;
  let stop: (() => void) | undefined;
  let channelStatus: "connecting" | ChannelState = "connecting";
  let stationRequest: { controller: AbortController; pending: Promise<void> } | undefined;
  let weatherRequest: { controller: AbortController; pending: Promise<void> } | undefined;
  let lastWeatherAttempt = 0;
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  let changeTimer: ReturnType<typeof setTimeout> | undefined;
  let freshnessTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function publish(update: Partial<ReliefStoreSnapshot>) {
    snapshot = { ...snapshot, ...update };
    listeners.forEach((listener) => listener());
  }

  function updateClock() {
    const nowMs = Date.now();
    const weather = snapshot.weather.data
      ? { ...snapshot.weather, data: withWeatherAge(snapshot.weather.data, nowMs) }
      : snapshot.weather;
    publish({ nowMs, weather });
  }

  async function refreshStations(replacePending = false) {
    if (!listeners.size || !host.online()) return;
    if (stationRequest && !replacePending) return stationRequest.pending;
    stationRequest?.controller.abort();

    const controller = new AbortController();
    publish({ sync: { ...snapshot.sync, isRefreshing: true } });
    const pending = transport.getRelief(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      stationRequest = undefined;
      const sync = { ...snapshot.sync, isRefreshing: false };
      const nowMs = Date.now();

      if (!result.ok) {
        publish({ relief: { status: "error", data: snapshot.relief.data, error: result.error }, sync, nowMs });
        return;
      }

      clearTimeout(freshnessTimer);
      const expiresIn = Math.max(0, Date.parse(result.data.asOf) + 2 * minuteMs + 1 - nowMs);
      freshnessTimer = setTimeout(updateClock, expiresIn);
      publish({
        relief: { status: "ready", data: result.data, error: null },
        sync: { ...sync, lastSyncedAt: result.data.asOf },
        nowMs,
      });
    });
    stationRequest = { controller, pending };
    return pending;
  }

  async function refreshWeather(force = false) {
    if (!listeners.size || !host.online() || !host.visible()) return;
    if (weatherRequest) return weatherRequest.pending;
    if (!force && Date.now() - lastWeatherAttempt < weatherRefreshMs) return;

    const controller = new AbortController();
    lastWeatherAttempt = Date.now();
    const pending = transport.getWeather(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      weatherRequest = undefined;
      const nowMs = Date.now();

      if (result.ok) {
        publish({ weather: { status: "ready", data: withWeatherAge(result.data, nowMs), error: null }, nowMs });
      } else {
        const data = snapshot.weather.data ? withWeatherAge(snapshot.weather.data, nowMs, true) : null;
        publish({ weather: { status: "error", data, error: result.error }, nowMs });
      }
    });
    weatherRequest = { controller, pending };
    return pending;
  }

  function abortRequests() {
    stationRequest?.controller.abort();
    weatherRequest?.controller.abort();
    stationRequest = undefined;
    weatherRequest = undefined;
    lastWeatherAttempt = 0;
  }

  function updateConnection() {
    const connection = host.online() ? channelStatus : "offline";
    if (pollTimer && snapshot.sync.connection === connection) return;

    clearInterval(pollTimer);
    pollTimer = undefined;
    publish({ sync: { ...snapshot.sync, connection } });
    if (connection === "offline") return;

    pollTimer = setInterval(() => {
      if (host.visible()) void refreshStations();
    }, connection === "connected" ? minuteMs : 15_000);
  }

  function onFocus() {
    if (!host.visible()) return;
    updateClock();
    void refreshStations();
    void refreshWeather();
  }

  function onNetworkChange() {
    updateConnection();
    if (host.online()) {
      void refreshStations(true);
      void refreshWeather(true);
    } else {
      abortRequests();
      publish({ sync: { ...snapshot.sync, isRefreshing: false } });
    }
  }

  function start() {
    channelStatus = "connecting";
    updateClock();
    updateConnection();
    void refreshStations();
    void refreshWeather();
    let channelActive = true;
    const disconnect = transport.connect((status) => {
      if (!channelActive) return;
      channelStatus = status;
      updateConnection();
      if (status === "connected") void refreshStations(true);
    }, () => {
      if (!channelActive || changeTimer) return;
      changeTimer = setTimeout(() => {
        changeTimer = undefined;
        void refreshStations(true);
      }, 250);
    });

    if (!disconnect) {
      channelStatus = "polling";
      updateConnection();
    }

    const removeHostListeners = host.listen(onNetworkChange, onFocus);
    const clock = setInterval(() => {
      if (!host.visible()) return;
      updateClock();
      void refreshWeather();
    }, minuteMs);

    return () => {
      channelActive = false;
      disconnect?.();
      removeHostListeners();
      clearInterval(clock);
      clearInterval(pollTimer);
      clearTimeout(changeTimer);
      clearTimeout(freshnessTimer);
      pollTimer = undefined;
      changeTimer = undefined;
      abortRequests();
      snapshot = { ...snapshot, sync: { ...snapshot.sync, isRefreshing: false } };
    };
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) stop = start();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          stop?.();
          stop = undefined;
        }
      };
    },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initialSnapshot,
    refreshStations,
    async refresh() {
      updateClock();
      await Promise.all([refreshStations(true), refreshWeather(true)]);
    },
  };
}
