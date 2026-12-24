"use client";

import { WeatherCard } from "./WeatherCard";
import { Metric, RecordTable, StationChart } from "./Dashboard";
import { DataNotice } from "./DataNotice";
import { eastCenter } from "./district";
import { Count, useEntrance } from "./Motion";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Scan,
  RotateCcw,
  Layers,
  ChevronDown,
  Plus,
  MapPinOff,
  CalendarDays,
  ChevronRight,
  Droplet,
  List,
  Map,
  MapPin,
  Route,
  Search,
  TriangleAlert,
  Umbrella,
  X,
} from "lucide-react";
import { MapLoader, type MapItem } from "./MapLoader";
import { usePreview } from "./demo/Preview";
import {
  available,
  categories,
  checkLabel,
  distance,
  inKarachi,
  metres,
  stamp,
  type Layer,
  type Point,
} from "./demo/fixtures";
import { Availability, Locate, resourceLabel } from "./Shared";

const icons = { Water: Droplet, Shade: Umbrella, Waste: TriangleAlert, Cleanups: CalendarDays };
const layers = Object.keys(icons) as Layer[];

export function CityMap() {
  const { camps, events, publicReports, live, setDestination } = usePreview();
  const [filters, setFilters] = useState<Layer[]>(["Water", "Shade"]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [origin, setOrigin] = useState<Point>();
  const [showList, setShowList] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [fresh, setFresh] = useState(false);
  const [wasteCategory, setWasteCategory] = useState("");
  const [wasteSeverity, setWasteSeverity] = useState("");
  const [wasteStatus, setWasteStatus] = useState("Active");
  const [recenter, setRecenter] = useState(0);
  const [legend, setLegend] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<number | null>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const ready = !live || Boolean(live.data.relief.data);
  const publicReady = !live || Boolean(live.data.publicLayers.data);
  const waterPoints = camps.filter((camp) => camp.water);
  const shadePoints = camps.filter((camp) => camp.shade);
  const dataError = live?.data.relief.error ?? live?.data.publicLayers.error;
  const items: MapItem[] = [];
  for (const camp of camps) {
    const water = filters.includes("Water") && camp.water === true;
    const shade = filters.includes("Shade") && camp.shade === true;
    const unknownWater = filters.includes("Water") && camp.water === null;
    const unknownShade = filters.includes("Shade") && camp.shade === null;
    const eligible = (water || shade) && available(camp);
    if ((!water && !shade && !unknownWater && !unknownShade) || (fresh && !eligible)) continue;
    items.push({
      ...camp,
      layer: water || (!shade && unknownWater) ? "Water" : "Shade",
      inactive: !eligible,
    });
  }
  if (filters.includes("Waste")) {
    for (const report of publicReports) {
      if (
        (wasteCategory && report.name !== wasteCategory) ||
        (wasteSeverity && report.severity !== wasteSeverity)
      )
        continue;
      if (
        wasteStatus === "Resolved"
          ? report.status === "Resolved"
          : ["Verified", "Scheduled"].includes(report.status)
      )
        items.push({
          id: report.id,
          name: report.name,
          area: report.area,
          point: report.point,
          layer: "Waste",
        });
    }
  }
  if (filters.includes("Cleanups")) {
    for (const event of events) {
      if (event.status === "Scheduled")
        items.push({
          id: event.id,
          name: event.name,
          area: event.area,
          point: event.point,
          layer: "Cleanups",
        });
    }
  }
  const results = items
    .filter((item) => (item.name + " " + item.area).toLowerCase().includes(query.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(a.inactive ?? false) - Number(b.inactive ?? false) ||
        distance(origin ?? eastCenter, a.point) - distance(origin ?? eastCenter, b.point) ||
        a.id.localeCompare(b.id),
    );
  const current = results.find((item) => item.id === selected);
  const camp = camps.find((item) => item.id === current?.id);
  const issue = publicReports.find((item) => item.id === current?.id);
  const event = events.find((item) => item.id === current?.id);

  useEntrance(root, filters.join() + fresh + showList, ".result");
  useEntrance(root, current?.id ?? "", ".details");
  function close() {
    setSelected("");
    const returnTarget = lastFocus.current?.getClientRects().length
      ? lastFocus.current
      : root.current?.querySelector<HTMLElement>(".mobile-switch");
    requestAnimationFrame(() => returnTarget?.focus({ preventScroll: true }));
    lastFocus.current = null;
  }
  function choose(id: string) {
    if (!selected && document.activeElement instanceof HTMLElement)
      lastFocus.current = document.activeElement;
    setSelected(id);
    setShowList(false);
    setPicking(false);
    setLegend(false);
    setError("");
  }
  useEffect(() => {
    if (!selected) return;
    root.current?.querySelector<HTMLElement>(".map-space")?.scrollIntoView({ block: "nearest" });
    root.current?.querySelector<HTMLButtonElement>(".details button")?.focus({ preventScroll: true });
  }, [selected]);
  function pick(point: Point) {
    if (!inKarachi(point)) return setError("Choose a point inside the Karachi demo area.");
    setShowList(false);
    setOrigin(point);
    setError("");
    setSelected("");
    setPicking(false);
  }
  function reset() {
    setShowList(false);
    setFilters(["Water", "Shade"]);
    setQuery("");
    setFresh(false);
    setWasteStatus("Active");
    setWasteCategory("");
    setWasteSeverity("");
    setSelected("");
    setPicking(false);
    setOrigin(undefined);
    setRecenter((value) => value + 1);
    setError("");
  }
  function toggle(layer: Layer) {
    setFilters(filters.includes(layer) ? filters.filter((value) => value !== layer) : [...filters, layer]);
    setSelected("");
  }

  return (
    <div
      ref={root}
      className={["explorer", showList ? "list-mode" : "", current ? "has-selection" : ""].join(" ")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (selected) close();
          setLegend(false);
          setPicking(false);
          setError("");
        }
      }}
    >
      <div className="row between overview-title">
        <h1>City overview</h1>
        <Link className="btn" href="/reports/new">
          <Plus size={18} />
          Report an issue
        </Link>
      </div>
      {live?.data.sync.connection === "offline" && (
        <DataNotice error>
          Offline. Showing last known records. Check availability before travelling.
        </DataNotice>
      )}
      {live && dataError && (
        <DataNotice error retry={() => void live.refresh()}>
          {dataError.message} {ready || publicReady ? "Showing available records." : ""}
        </DataNotice>
      )}
      <section className="metrics" aria-label="City totals">
        <Metric
          icon={Droplet}
          tone="blue"
          label="Water stations"
          value={ready ? waterPoints.length : undefined}
          detail={waterPoints.filter(available).length + " fresh & open"}
        />
        <Metric
          icon={Umbrella}
          tone="teal"
          label="Shade points"
          value={ready ? shadePoints.length : undefined}
          detail={shadePoints.filter(available).length + " fresh & open"}
        />
        <Metric
          icon={TriangleAlert}
          tone="rust"
          label="Active reports"
          value={
            publicReady
              ? publicReports.filter((item) => ["Verified", "Scheduled"].includes(item.status)).length
              : undefined
          }
          detail="Verified or scheduled"
        />
        <Metric
          icon={CalendarDays}
          tone="purple"
          label="Cleanups"
          value={publicReady ? events.filter((item) => item.status === "Scheduled").length : undefined}
          detail="Scheduled events"
        />
      </section>
      <section className="discovery panel" aria-label="Relief directory">
        <div className="finder">
          <div className="row between">
            <h2>Relief map</h2>
            <div className="row">
              <button className="plain" onClick={reset}>
                <RotateCcw size={15} />
                Reset
              </button>
              <button
                className="mobile-switch"
                aria-pressed={showList}
                onClick={() => {
                  setShowList(!showList);
                  setSelected("");
                }}
              >
                {showList ? (
                  <>
                    <Map size={18} />
                    Show map
                  </>
                ) : (
                  <>
                    <List size={18} />
                    View list ({results.length})
                  </>
                )}
              </button>
            </div>
          </div>
          <div className="map-search">
            <label className="search">
              <Search size={20} />
              <input
                type="search"
                aria-label="Search places and areas"
                placeholder="Search a station or area"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected("");
                }}
              />
            </label>
            <Locate onPoint={pick} />
          </div>
          <div className="layer-bar" aria-label="Map layers" role="group">
            {layers.map((layer) => {
              const Icon = icons[layer];
              return (
                <button
                  key={layer}
                  className={layer}
                  aria-pressed={filters.includes(layer)}
                  onClick={() => toggle(layer)}
                >
                  <Icon size={18} />
                  {layer}
                </button>
              );
            })}
            <label className="row">
              <input
                type="checkbox"
                checked={fresh}
                onChange={(e) => {
                  setFresh(e.target.checked);
                  setSelected("");
                }}
              />
              Fresh only
            </label>
          </div>
          {filters.includes("Waste") && (
            <details className="waste-filters">
              <summary>Waste filters</summary>
              <label>
                Status
                <select
                  value={wasteStatus}
                  onChange={(e) => {
                    setWasteStatus(e.target.value);
                    setSelected("");
                  }}
                >
                  <option>Active</option>
                  <option>Resolved</option>
                </select>
              </label>
              <label>
                Category
                <select
                  value={wasteCategory}
                  onChange={(e) => {
                    setWasteCategory(e.target.value);
                    setSelected("");
                  }}
                >
                  <option value="">All categories</option>
                  {categories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label>
                Severity
                <select
                  value={wasteSeverity}
                  onChange={(e) => {
                    setWasteSeverity(e.target.value);
                    setSelected("");
                  }}
                >
                  <option value="">All levels</option>
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </label>
            </details>
          )}
        </div>
        {!showList && (
          <div className="map-space">
            <MapLoader
              citywide
              recenter={recenter}
              items={results}
              focus={current?.point ?? origin ?? (query ? results[0]?.point : undefined)}
              selected={current?.id}
              pinLabels={["Start"]}
              pins={origin ? [origin] : undefined}
              onSelect={picking ? undefined : choose}
              onPin={picking ? pick : undefined}
              onPinMove={(_, point) => pick(point)}
            />
            <div className="map-tools">
              <button
                className="plain"
                aria-pressed={picking}
                onClick={() => {
                  setPicking(!picking);
                  setSelected("");
                  setError("");
                }}
              >
                <MapPin size={17} />
                {picking ? "Cancel pin" : "Drop pin"}
              </button>
            </div>
            {(picking || error || !results.length) && (
              <p className="map-message" role="status">
                {error ||
                  (picking
                    ? "Tap the map to set your starting point"
                    : live?.data.relief.status === "loading"
                      ? "Loading relief stations…"
                      : "No matches in the Karachi demo area. Change the search or layers.")}
              </p>
            )}

            <button
              className="recenter icon-button"
              aria-label="Reset map to Karachi"
              title="Reset map to Karachi"
              onClick={() => {
                setSelected("");
                setRecenter((value) => value + 1);
                setOrigin(undefined);
                setQuery("");
              }}
            >
              <Scan size={21} />
            </button>
            <div className={"legend " + (legend ? "expanded" : "")}>
              <button aria-expanded={legend} onClick={() => setLegend(!legend)}>
                <Layers size={17} />
                Legend
                <ChevronDown size={15} />
              </button>
              <div>
                {layers.map((layer) => {
                  const Icon = icons[layer];
                  return (
                    <span key={layer} className={layer}>
                      <Icon size={15} />
                      {layer}
                    </span>
                  );
                })}
                <span>
                  <i />
                  Dashed rim · Check status
                </span>
              </div>
            </div>
            {current && (
              <section
                key={current.id}
                className="details"
                onTouchStart={(e) => {
                  swipeStart.current =
                    e.currentTarget.scrollTop === 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
                }}
                onTouchEnd={(e) => {
                  if (swipeStart.current !== null && e.changedTouches[0].clientY - swipeStart.current > 60)
                    close();
                  swipeStart.current = null;
                }}
                aria-label="Selected place"
                aria-live="polite"
              >
                <div className="row between">
                  <h2>{current.name}</h2>
                  <button className="icon-button" aria-label="Close details" onClick={close}>
                    <X />
                  </button>
                </div>
                <p>
                  {current.area} · {metres(distance(origin ?? eastCenter, current.point))} straight-line
                </p>
                {camp && (
                  <>
                    <div className="row wrap">
                      <Availability camp={camp} />
                      {
                        <span className="row">
                          <Droplet size={18} />
                          Water {resourceLabel(camp.water)}
                        </span>
                      }
                      {
                        <span className="row">
                          <Umbrella size={18} />
                          Shade {resourceLabel(camp.shade)}
                        </span>
                      }
                    </div>
                    <small>
                      {camp.hours || "Hours unknown"} · {checkLabel(camp)}
                      {camp.checkedAt ? " (" + stamp(new Date(camp.checkedAt).toISOString()) + ")" : ""}
                      {(!live || camp.record?.isDemo) && " · Demo station"}
                    </small>
                    {!available(camp) && (
                      <p>
                        {camp.syncStale
                          ? "Station data has not synced recently. Confirm availability before visiting."
                          : "Check availability before visiting."}
                      </p>
                    )}
                    <Link className="btn" href="/trip" onClick={() => setDestination(camp)}>
                      <Route size={18} />
                      Plan a trip
                    </Link>
                  </>
                )}
                {issue && (
                  <>
                    <p>
                      {issue.status} · {issue.severity} severity
                    </p>
                    <Link className="btn" href={"/reports/" + issue.id}>
                      View report
                    </Link>
                  </>
                )}
                {event && (
                  <>
                    <p>{stamp(event.start)}</p>
                    <Link className="btn" href={"/cleanups/" + event.id}>
                      View cleanup
                    </Link>
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </section>
      <aside className="insights">
        <WeatherCard />
        {ready ? (
          <StationChart camps={camps} />
        ) : (
          <DataNotice loading={!dataError}>
            {dataError ? "Station chart unavailable" : "Loading stations…"}
          </DataNotice>
        )}
      </aside>
      <section className="directory panel">
        <div className="row between wrap">
          <h2 aria-live="polite">
            <Count value={results.length} /> nearby {results.length === 1 ? "place" : "places"}
          </h2>
          <small>Straight-line from {origin ? "your pin" : "PECHS"} · Fresh checks under 30 min</small>
        </div>
        {live && !results.length && live.data.relief.status === "loading" && (
          <p role="status">Loading relief stations…</p>
        )}
        {!results.length && live?.data.relief.status !== "loading" && (
          <p role="status" className="row wrap">
            <MapPinOff /> No matching places.{" "}
            <button className="plain" onClick={reset}>
              Reset filters
            </button>
          </p>
        )}
        {results.length > 0 && (
          <RecordTable
            columns={["Location", "Resource", "Status", "Last check", "Distance"]}
            label="Map results"
          >
            {results.map((item) => {
              const Icon = icons[item.layer];
              const station = camps.find((value) => value.id === item.id);
              return (
                <tr key={item.id} className="result" data-active={item.id === selected}>
                  <td>
                    <button
                      className="row"
                      aria-pressed={item.id === selected}
                      onClick={() => choose(item.id)}
                    >
                      <span className={"place-icon " + item.layer}>
                        <Icon size={18} />
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {item.area}
                          {station?.record?.isDemo && " · Demo"}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td>
                    {station
                      ? station.water && station.shade
                        ? "Water & shade"
                        : station.water
                          ? "Water"
                          : station.shade
                            ? "Shade"
                            : "Unknown"
                      : item.layer}
                  </td>
                  <td>
                    {station ? (
                      <Availability camp={station} />
                    ) : (
                      (publicReports.find((report) => report.id === item.id)?.status ?? "Scheduled")
                    )}
                  </td>
                  <td>{station ? checkLabel(station) : "—"}</td>
                  <td>
                    <span className="row">
                      {metres(distance(origin ?? eastCenter, item.point))}
                      <ChevronRight size={16} />
                    </span>
                  </td>
                </tr>
              );
            })}
          </RecordTable>
        )}
      </section>
    </div>
  );
}
