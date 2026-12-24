"use client";

import dynamic from "next/dynamic";
import type { Layer, Place, Point } from "./demo/fixtures";

export interface MapItem extends Place {
  layer: Layer;
  inactive?: boolean;
}

export interface MapProps {
  items: MapItem[];
  selected?: string;
  focus?: Point;
  pins?: Point[];
  route?: Point[];
  onSelect?: (id: string) => void;
  onPin?: (point: Point) => void;
}

export const MapLoader = dynamic<MapProps>(() => import("./ReliefMap"), {
  ssr: false,
  loading: () => (
    <div className="map-frame map-loading" role="status">
      Loading Karachi map…
    </div>
  ),
});
