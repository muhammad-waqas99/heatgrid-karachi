"use client";

import dynamic from "next/dynamic";
import type { CoverageCell } from "@/lib/engine/coverage";
import type { Layer, Place, Point } from "./demo/fixtures";

export interface MapItem extends Place {
  layer: Layer;
  inactive?: boolean;
  detail?: string;
}

export interface MapProps {
  east?: boolean;
  cells?: readonly CoverageCell[];
  citywide?: boolean;
  recenter?: number;
  items: MapItem[];
  selected?: string;
  focus?: Point;
  pins?: Point[];
  pinLabels?: string[];
  route?: Point[];
  stop?:Point;
  split?:number;
  comparison?:Point[];
  legLabels?:string[];
  journey?:boolean;
  fitEvents?: boolean;
  onSelect?: (id: string) => void;
  onPin?: (point: Point) => void;
  onPinMove?: (index: number, point: Point) => void;
}

export const MapLoader = dynamic<MapProps>(() => import("./ReliefMap"), {
  ssr: false,
  loading: () => (
    <div aria-busy="true" className="map-frame map-loading" role="status">
      Loading Karachi map…
    </div>
  ),
});
