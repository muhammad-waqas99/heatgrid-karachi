"use client";

import dynamic from "next/dynamic";

const ReliefMap = dynamic(() => import("./ReliefMap"), {
  ssr: false,
  loading: () => <div className="map-frame map-loading" role="status">Loading the Karachi map…</div>,
});

export function MapLoader() {
  return <ReliefMap />;
}
