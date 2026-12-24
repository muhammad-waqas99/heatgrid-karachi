"use client";

import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { center, inKarachi } from "./demo/fixtures";
import type { MapProps } from "./MapLoader";
import "leaflet/dist/leaflet.css";

const symbols = {
  Water: '<path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z"/>',
  Shade: '<path d="M2 12a10 10 0 0 1 20 0H2Zm10 0v8a2 2 0 0 0 4 0"/>',
  Waste: '<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3v1"/>',
  Cleanups: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
};

export default function ReliefMap({
  items,
  selected,
  focus,
  pins,
  route,
  onSelect,
  onPin,
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<L.Map | null>(null);
  const [tileError, setTileError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, {
      zoomControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
    }).setView(center, 13);
    instance.current = map;
    L.control.zoom({ position: "bottomright" }).addTo(map);
    let failed = false;
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    });
    tiles.on("loading", () => {
      failed = false;
    });
    tiles.on("tileerror", () => {
      failed = true;
      setTileError(true);
    });
    tiles.on("load", () => setTileError(failed));
    tiles.addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
      instance.current = null;
    };
  }, [attempt]);

  useEffect(() => {
    const map = instance.current;
    if (!map) return;
    const group = L.layerGroup().addTo(map);
    if (route?.length && route.every(inKarachi)) {
      L.polyline(route, { weight: 8, color: "white" }).addTo(group);
      L.polyline(route, { weight: 4, color: "#104F7D" }).addTo(group);
    }
    const seen = new Set<string>();
    for (const item of items) {
      if (!inKarachi(item.point)) continue;
      const duplicate = seen.has(item.point.join());
      seen.add(item.point.join());
      const active = item.id === selected;
      const icon = L.divIcon({
        className: [
          "map-pin",
          item.layer,
          active ? "chosen" : "",
          item.inactive ? "inactive" : "",
        ].join(" "),
        iconSize: [36, 36],
        iconAnchor: [duplicate ? -2 : 18, 18],
        html:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' +
          symbols[item.layer] +
          "</svg>",
      });
      const marker = L.marker(item.point, {
        icon,
        title: item.name,
        alt: item.name,
        zIndexOffset: active ? 1000 : 0,
        interactive: !!onSelect,
        keyboard: !!onSelect,
      }).addTo(group);
      marker.on("click", () => onSelect?.(item.id));
      if (active) {
        const label = document.createElement("strong");
        label.textContent = item.name;
        marker
          .bindTooltip(label, { permanent: true, direction: "top", offset: [0, -20] })
          .openTooltip();
      }
    }
    pins?.forEach((point, index) => {
      if (inKarachi(point))
        L.circleMarker(point, {
          color: "#102D35",
          fillColor: "#FFB23E",
          fillOpacity: 1,
          radius: 10,
        })
          .bindTooltip(index ? "B" : "A", { permanent: true })
          .addTo(group);
    });
    function pick(event: L.LeafletMouseEvent) {
      onPin?.([event.latlng.lat, event.latlng.lng]);
    }
    if (onPin) map.on("click", pick);
    return () => {
      map.off("click", pick);
      group.remove();
    };
  }, [items, selected, pins, route, onSelect, onPin, attempt]);

  useEffect(() => {
    const map = instance.current;
    if (route?.length) map?.fitBounds(L.latLngBounds(route), { padding: [35, 35], animate: false });
    else if (map && focus && inKarachi(focus)) {
      map.invalidateSize({ pan: false });
      const zoom = focus === center ? 13 : 14;
      const location = map.project(focus, zoom);
      if (selected && window.matchMedia("(max-width: 850px)").matches) {
        location.y += map.getSize().y * 0.19;
      }
      map.setView(map.unproject(location, zoom), zoom, { animate: false });
    }
  }, [focus, route, selected, attempt]);

  return (
    <div className="map-frame">
      <div className="map-canvas" ref={container} role="region" aria-label="Karachi street map" />
      {tileError && (
        <div className="tile-status" role="status">
          Map tiles unavailable{" "}
          <button type="button" onClick={() => setAttempt(attempt + 1)}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
