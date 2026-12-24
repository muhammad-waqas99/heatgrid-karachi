"use client";

import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

export default function ReliefMap() {
  const container = useRef<HTMLDivElement>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    if (!container.current) return;

    const map = L.map(container.current, { scrollWheelZoom: false }).setView([24.8607, 67.0011], 12);
    let failedTiles = false;
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    });

    tiles.on("loading", () => { failedTiles = false; });
    tiles.on("tileerror", () => {
      failedTiles = true;
      setTileError(true);
    });
    tiles.on("load", () => setTileError(failedTiles));
    tiles.addTo(map);

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      tiles.off();
      map.remove();
    };
  }, []);

  return (
    <div className="map-frame">
      <div className="map-canvas" ref={container} role="region" aria-label="Karachi street map" />
      {tileError && <p className="tile-status" role="status">Some map tiles are unavailable.</p>}
    </div>
  );
}
