import type { CitizenActivity } from "@/lib/queries";
import type { CityLayerFilters } from "@/lib/rpc";
import type { CityLayers } from "@/lib/types";
import type { DataState, UseReliefDataResult } from "./useReliefData";

export interface UseCityDataOptions {
  filters?: CityLayerFilters;
  includeOwnActivity?: boolean;
}

export interface UseCityDataResult extends UseReliefDataResult {
  publicLayers: DataState<CityLayers>;
  ownActivity: DataState<CitizenActivity> | null;
}

export type UseCityData = (options?: UseCityDataOptions) => UseCityDataResult;
