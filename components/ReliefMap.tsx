"use client";
import { gsap } from "gsap";

import L from "leaflet";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { center, distance, inKarachi, type Point } from "./demo/fixtures";
import { eastBoundary, eastCenter, inEast } from "./district";
import type { MapProps, MapItem } from "./MapLoader";
import "leaflet/dist/leaflet.css";

const symbols = {
  Water: '<path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z"/><path d="M9 15q0 2 2 3"/>',
  Shade: '<path d="M2 12a10 10 0 0 1 20 0H2Zm10 0v8a2 2 0 0 0 4 0"/>',
  Waste: '<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3v1"/>',
  Cleanups: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
};

function pinDirections(items: MapItem[]) {
  const sorted = [...items].sort((a, b) => a.point[0] - b.point[0] || a.point[1] - b.point[1]);
  const directions = new Map<string, number>();
  for (const [index, item] of sorted.entries()) {
    if (directions.has(item.id)) continue;
    for (let next = index + 1; next < sorted.length; next++) {
      const other = sorted[next];
      if (other.point[0] - item.point[0] > 0.003) break;
      if (directions.has(other.id) || distance(item.point, other.point) > 300) continue;
      const side = item.point[1] <= other.point[1] ? -1 : 1;
      directions.set(item.id, side);
      directions.set(other.id, -side);
      break;
    }
  }
  return directions;
}

function iconFor(item: MapItem, side: number) {
  return L.divIcon({
    className: [
      "map-pin",
      item.layer,
      item.inactive ? "inactive" : "",
      side ? (side > 0 ? "east-pin" : "west-pin") : "",
    ].join(" "),
    iconSize: [34, 34],
    iconAnchor: [17 - 13 * side, side ? 32 : 37],
    html:
      '<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' +
      symbols[item.layer] +
      "</svg></span>",
  });
}

const cityCenter: Point = [24.861, 67.048];

function cityZoom(width: number) {
  return width < 520 ? 12 : 12.5;
}

function eastZoom(width: number) {
  return width < 380 ? 12.75 : width < 500 ? 13 : width < 820 ? 13.5 : 14;
}

function createMap(
  container: HTMLDivElement,
  east: boolean,
  citywide: boolean,
  focus?: Point,
  route?: Point[],
) {
  const map = L.map(container, {
    zoomControl: false,
    zoomAnimation: false,
    fadeAnimation: false,
    markerZoomAnimation: false,
    minZoom: east && !citywide ? 12 : 10,
    maxZoom: 19,
    maxBounds: east && !citywide ? L.latLngBounds(eastBoundary).pad(0.15) : undefined,
    maxBoundsViscosity: 1,
    zoomSnap: 0.25,
    zoomDelta: 1,
  });
  if (route?.length && route.every(inKarachi))
    map.fitBounds(route, { paddingTopLeft: [40, 60], paddingBottomRight: [78, 42] });
  else
    map.setView(
      focus ?? (citywide ? cityCenter : east ? eastCenter : center),
      focus ? 15 : citywide ? cityZoom(container.clientWidth) : east ? eastZoom(container.clientWidth) : 13,
    );
  L.control.zoom({ position: "bottomright" }).addTo(map);
  if (east && !citywide) {
    const frame: Point[] = [
      [23, 66],
      [26, 66],
      [26, 69],
      [23, 69],
    ];
    L.polygon([frame, eastBoundary], {
      stroke: false,
      fillColor: "#283f56",
      fillOpacity: 0.2,
      interactive: false,
    }).addTo(map);
    L.polyline(eastBoundary, {
      color: "#104f7d",
      weight: 2,
      dashArray: "5 6",
      interactive: false,
    }).addTo(map);
  }
  return map;
}

export default function ReliefMap({
  items,
  selected,
  focus,
  pins,
  pinLabels,
  route,
  stop,
  split,
  comparison,
  legLabels,
  journey,
  fitEvents,
  onSelect,
  cells,
  onPin,
  onPinMove,
  east = false,
  citywide = false,
  recenter,
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, { marker: L.Marker; key: string }>());
  const [tileStatus, setTileStatus] = useState("");
  const [attempt, setAttempt] = useState(0);
  const refitRoute = useEffectEvent(() => {
    if (fitEvents && items.length) {
      instance.current?.fitBounds(
        items.map((i) => i.point),
        { paddingTopLeft: [62, 72], paddingBottomRight: [68, 46], maxZoom: 15, animate: false },
      );
      return;
    }
    if (route?.length && route.every(inKarachi))
      instance.current?.fitBounds([...route, ...(pins ?? [])], { padding: [38, 40], animate: false });
  });
  const initialize = useEffectEvent((node: HTMLDivElement) => createMap(node, east, citywide, focus, route));
  const pick = useEffectEvent((point: Point) => onPin?.(point));
  const movePin = useEffectEvent((index: number, point: Point) => onPinMove?.(index, point));
  const draggablePins = Boolean(onPinMove);
  const select = useEffectEvent((id: string, point: Point) => {
    if (onSelect) onSelect(id);
    else onPin?.(point);
  });
  useEffect(() => {
    if (!container.current) return;
    const map = initialize(container.current);
    instance.current = map;
    const registry = markers.current;
    map.on("click", ({ latlng }) => pick([latlng.lat, latlng.lng]));
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      refitRoute();
    });
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      registry.clear();
      map.remove();
      instance.current = null;
    };
  }, [citywide, east]);

  useEffect(() => {
    const map = instance.current;
    if (!map) return;
    let failed = false;
    let timeout: number | undefined;
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      updateWhenIdle: true,
      keepBuffer: 1,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    });
    tiles.on("loading", () => {
      failed = false;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setTileStatus("Still loading streets…"), 5500);
    });
    tiles.on("tileerror", () => {
      failed = true;
      window.clearTimeout(timeout);
      setTileStatus("Map tiles unavailable");
    });
    tiles.on("load", () => {
      window.clearTimeout(timeout);
      if (!failed) setTileStatus("");
    });
    tiles.addTo(map);
    return () => {
      window.clearTimeout(timeout);
      tiles.remove();
      tiles.off();
    };
  }, [citywide, east, attempt]);

  useEffect(() => {
    const map = instance.current;
    if (!map || !cells?.length) return;
    const group = L.layerGroup().addTo(map);
    const bounds = L.latLngBounds(cells.flatMap((cell) => cell.bounds));

    for (const cell of cells) {
      const { classification, zone } = cell;
      const color =
        classification === "good" ? "#14563d" : classification === "limited" ? "#854d0e" : "#882c1a";
      const label = document.createElement("span");
      label.textContent = classification === "good" ? "G" : classification === "limited" ? "L" : "S";
      L.rectangle(cell.bounds, {
        color,
        weight: 2,
        dashArray: classification === "limited" ? "6 4" : undefined,
        fillOpacity: 0.25,
      })
        .bindTooltip(label, { permanent: true, direction: "center", className: "coverage-cell-label" })
        .addTo(group);
      label.setAttribute("title", zone.id + " · " + classification);
    }
    map.fitBounds(bounds, { padding: [20, 20], animate: false });
    return () => {
      group.remove();
    };
  }, [cells, citywide, east]);

  const interactive = !!onSelect;
  useEffect(() => {
    const map = instance.current;
    if (!map) return;
    const registry = markers.current;
    const visible = new Set<string>();
    const directions = pinDirections(items);
    for (const item of items) {
      if (!(east && !citywide ? inEast(item.point) : inKarachi(item.point))) continue;
      visible.add(item.id);
      const position = item.point.join();
      const side = directions.get(item.id) ?? 0;
      const key = [item.name, item.layer, item.inactive, position, interactive, side].join("|");
      const existing = registry.get(item.id);
      let marker = existing?.marker;
      if (!marker || existing?.key !== key) {
        marker?.remove();
        marker = L.marker(item.point, {
          icon: iconFor(item, side),
          riseOnHover: true,
          title: item.name,
          keyboard: interactive,
          interactive,
          alt: item.name,
        }).addTo(map);
        marker.on("click", () => select(item.id, item.point));
        if (interactive)
          marker.getElement()?.addEventListener("keydown", (e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            e.stopPropagation();
            select(item.id, item.point);
          });
        const label = document.createElement("span");
        label.textContent = item.name;
        marker.bindTooltip(label, { direction: "top", offset: [side * 13, -39] });
        registry.set(item.id, { marker, key });
      }
      const active = selected === item.id;
      const node = marker.getElement();
      node?.classList.toggle("chosen", active);
      node?.setAttribute("role", interactive ? "button" : "img");
      node?.setAttribute(
        "aria-label",
        item.name + ", " + item.layer + (item.detail ? ", " + item.detail : ""),
      );
      if (interactive) node?.setAttribute("aria-pressed", String(active));
      marker.setZIndexOffset(active ? 1000 : 0);
      if (active) marker.openTooltip();
      else marker.closeTooltip();
    }
    for (const [id, { marker }] of registry) {
      if (visible.has(id)) continue;
      marker.remove();
      registry.delete(id);
    }
  }, [citywide, east, items, interactive, selected]);

  const pinKey = JSON.stringify([pins, pinLabels, stop, split, legLabels]);
  const drawRoute = useEffectEvent(() => {
    const map = instance.current;
    if (!map) return;
    const drawings: gsap.core.Tween[] = [];
    const group = L.layerGroup().addTo(map);
    if (route?.length && route.every(inKarachi)) {
      const style = { smoothFactor: 0, interactive: false };
      const parts = split ? [route.slice(0, split + 1), route.slice(split)] : [route];
      parts.forEach((part, i) => {
        const color = i ? "#007968" : "#1768de";
        const delay = i ? 0.75 : 0;
        const duration = split ? 0.75 : 1.3;
        for (const options of [
          { weight: 9, color: "white", className: "route-casing" },
          {
            weight: 5,
            color,
            className: "hg-route",
            interactive: !!legLabels?.[i],
            bubblingMouseEvents: false,
          },
        ]) {
          const line = L.polyline(part, { ...style, ...options, noClip: true }).addTo(group);
          if (options.interactive && legLabels?.[i]) line.bindTooltip(legLabels[i], { sticky: true });
          const path = line.getElement();
          if (journey && path && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
            path.setAttribute("pathLength", "1");
            drawings.push(
              gsap.fromTo(
                path,
                { strokeDasharray: "1 1", strokeDashoffset: 1 },
                {
                  strokeDashoffset: 0,
                  duration,
                  delay,
                  ease: "power1.inOut",
                  clearProps: "strokeDasharray,strokeDashoffset",
                },
              ),
            );
          }
        }
        if (journey && part.length >= 3) {
          const mid = Math.floor(part.length / 2);
          const a = map.project(part[mid - 1]),
            b = map.project(part[mid]);
          const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          const arrow = L.marker(part[mid], {
            interactive: false,
            keyboard: false,
            zIndexOffset: -500,
            icon: L.divIcon({
              className: "journey-arrow",
              iconSize: [14, 14],
              html:
                '<svg viewBox="0 0 14 14" style="transform:rotate(' +
                angle +
                'deg)"><path d="M4 2 10 7 4 12" stroke="' +
                color +
                '" stroke-width="5" fill="none"/><path d="M4 2 10 7 4 12" stroke="white" stroke-width="2" fill="none"/></svg>',
            }),
          }).addTo(group);
          const el = arrow.getElement();
          if (el && !matchMedia("(prefers-reduced-motion: reduce)").matches)
            drawings.push(gsap.from(el, { opacity: 0, delay: delay + duration * 0.65, duration: 0.2 }));
        }
      });
      if (stop)
        L.marker(split ? route[split] : stop, {
          icon: L.divIcon({
            className: "water-waypoint",
            html:
              '<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">' +
              symbols.Water +
              "</svg>",
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
          title: "Water stop",
          zIndexOffset: 1500,
        })
          .bindTooltip("Water stop", { permanent: true, direction: "top", offset: [0, -13] })
          .addTo(group);
      pins?.forEach((pin, index) => {
        const endpoint = route[index ? route.length - 1 : 0];
        if (distance(pin, endpoint) < 2) return;
        L.circleMarker(endpoint, {
          className: "route-end",
          color: "white",
          fillColor: journey ? (index ? "#c02d36" : "#007867") : "#1258b5",
          fillOpacity: 1,
          radius: 6,
        })
          .bindTooltip(index ? "Route ends" : "Route starts")
          .addTo(group);
      });
    }
    pins?.forEach((point, index) => {
      if (!inKarachi(point)) return;
      const label = pinLabels?.[index] ?? (index ? "B" : "A");
      if (!draggablePins) {
        L.circleMarker(point, { color: "#102d35", fillColor: "#ffb23e", fillOpacity: 1, radius: 9 })
          .bindTooltip(label, { permanent: true })
          .addTo(group);
        return;
      }

      const marker = L.marker(point, {
        icon: L.divIcon({
          className: "position-pin" + (journey ? " journey-" + label : ""),
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
        draggable: true,
        autoPan: true,
        title: "Drag " + label + " pin",
      })
        .bindTooltip(label, { permanent: true, direction: "top", offset: [0, -12] })
        .addTo(group);
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLatLng();
        marker.setLatLng(point);
        movePin(index, [lat, lng]);
      });
    });
    return () => {
      drawings.forEach((t) => t.kill());
      group.remove();
    };
  });
  useEffect(() => drawRoute(), [citywide, draggablePins, east, pinKey, route, journey, recenter]);

  useEffect(() => {
    const map = instance.current;
    if (!map || !comparison?.length) return;
    const line = L.polyline(comparison, {
      interactive: false,
      dashArray: "6 8",
      color: "#a44913",
      weight: 4,
      smoothFactor: 0,
    }).addTo(map);
    return () => {
      line.remove();
    };
  }, [comparison, citywide, east]);
  const setViewport = useEffectEvent(() => {
    const map = instance.current;
    if (!map) return;
    map.invalidateSize({ animate: false });
    if (fitEvents && items.length) {
      refitRoute();
      return;
    }
    if (route?.length && route.every(inKarachi))
      map.fitBounds([...route, ...(pins ?? [])], {
        paddingTopLeft: journey ? [52, 85] : [40, 60],
        paddingBottomRight: journey ? [65, map.getSize().x < 500 ? 116 : 90] : [65, 50],
        animate: !!journey && !matchMedia("(prefers-reduced-motion: reduce)").matches,
        duration: 0.45,
      });
    else if (journey && pins?.length === 2) map.fitBounds(pins, { padding: [45, 60], maxZoom: 16 });
    else if (focus && inKarachi(focus)) {
      const zoom = selected ? Math.max(14, map.getZoom()) : 15;
      const point = map.project(focus, zoom);
      if (selected) {
        if (map.getSize().x < 620) point.y += map.getSize().y * 0.19;
        else point.x -= 124;
      }
      map.setView(map.unproject(point, zoom), zoom, { animate: false });
    } else if (citywide && !cells?.length) {
      map.setView(cityCenter, cityZoom(map.getSize().x), { animate: false });
    } else if (east && !citywide) {
      map.setView(eastCenter, eastZoom(map.getSize().x), { animate: false });
    }
  });
  const eventsKey = fitEvents ? items.map((x) => x.point.join()).join("|") : "";
  const journeyPins = journey ? pinKey : "";
  const focusKey = focus?.join();

  useEffect(
    () => setViewport(),
    [citywide, east, focusKey, route, selected, recenter, journey, journeyPins, eventsKey],
  );

  return (
    <div className="map-frame">
      <div
        ref={container}
        className="map-canvas"
        role="region"
        aria-label={east && !citywide ? "Karachi East street map" : "Karachi street map"}
      />
      {tileStatus && (
        <div className="tile-status" role="status">
          {tileStatus}{" "}
          <button
            type="button"
            onClick={() => {
              setTileStatus("");
              setAttempt(attempt + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
