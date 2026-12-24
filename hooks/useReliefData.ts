import type { ContractError } from "@/lib/errors";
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

export type UseReliefData = () => UseReliefDataResult;
