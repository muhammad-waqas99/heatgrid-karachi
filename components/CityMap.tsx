"use client";
import { freshMinutes } from "@/lib/engine/stations";
import {StationStrip} from "./StationStrip";
import { AnimatedDisclosure } from "./Disclosure";
import { CustomSelect } from "./CustomSelect";

import { Resources } from "./Charts";
import { waterStatus, stationTotals } from "@/lib/engine/stations";
import { WeatherCard } from "./WeatherCard";
import { createPortal } from "react-dom";
import { Choice, Handoff, RevealSearch } from "./OverviewControls";
import { Metric, RecordTable, StationChart } from "./Dashboard";
import { DataNotice } from "./DataNotice";
import { eastCenter } from "./district";
import { Count, Glide, useEntrance } from "./Motion";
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
  status,
  type Layer,
  type Point,
} from "./demo/fixtures";
import { Availability, Locate, resourceLabel } from "./Shared";

const icons = { Water: Droplet, Shade: Umbrella, Waste: TriangleAlert, Cleanups: CalendarDays };
const layers = Object.keys(icons) as Layer[];

export function CityMap() {
  const { camps: records, events, publicReports, live, setDestination } = usePreview();
  const [filters, setFilters] = useState<Layer[]>(["Water", "Shade"]);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setHost(document.getElementById("overview-search")));
    return () => cancelAnimationFrame(frame);
  }, []);
  const [condition, setCondition] = useState("");
  const [sort, setSort] = useState("Recommended");
  const [query, setQuery] = useState("");
  const { camps } = stationTotals(records);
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
      detail: status(camp) + " · " + checkLabel(camp),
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
  const matchingIds = new Set(camps.filter((c) => condition && status(c) === condition).map((c) => c.id));
  const results = items
    .filter((item) => !condition || matchingIds.has(item.id))
    .filter((item) => (item.name + " " + item.area).toLowerCase().includes(query.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(a.inactive ?? false) - Number(b.inactive ?? false) ||
        distance(origin ?? eastCenter, a.point) - distance(origin ?? eastCenter, b.point) ||
        a.id.localeCompare(b.id),
    );
  if (sort === "Name") results.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "Distance")
    results.sort((a, b) => distance(origin ?? eastCenter, a.point) - distance(origin ?? eastCenter, b.point));
  const current = results.find((item) => item.id === selected);
  const camp = camps.find((item) => item.id === current?.id);
  const issue = publicReports.find((item) => item.id === current?.id);
  const event = events.find((item) => item.id === current?.id);

  useEntrance(root, "city", ".metric,.discovery,.insights > section");
  useEntrance(root, filters.join() + fresh + showList, ".result");

  // Live refresh can remove a place while focus is inside its detail panel.
  // Keep focus on active filters if the user is already working elsewhere.
  const selectionMissing = Boolean(selected && !current);
  useEffect(() => {
    if (!selectionMissing) return;
    const frame = requestAnimationFrame(() => {
      setSelected("");
      lastFocus.current = null;
      if (document.activeElement !== document.body || !document.hasFocus()) return;
      const directory = root.current?.querySelector(".directory");
      const next = directory?.querySelector<HTMLElement>("[data-place]") ?? directory?.querySelector("h2");
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectionMissing]);
  const returnList = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [sheet, setSheet] = useState(true);
  function close() {
    const trigger = lastFocus.current;
    const originId = selected;
    setSelected("");
    setShowList(returnList.current);
    lastFocus.current = null;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const container = root.current;
        if (!container || container.querySelector(".details")) return;
        const fallback =
          container.querySelector<HTMLElement>('[data-place="' + CSS.escape(originId) + '"]') ??
          container.querySelector<HTMLElement>(".directory h2");
        const marker = trigger?.classList.contains("leaflet-marker-icon");
        const bounds = trigger?.getBoundingClientRect();
        const plane = trigger?.closest(".map-canvas")?.getBoundingClientRect();
        const onMap =
          plane &&
          bounds &&
          bounds.top >= plane.top &&
          bounds.bottom <= plane.bottom &&
          bounds.left >= plane.left &&
          bounds.right <= plane.right;
        const target =
          trigger?.isConnected && trigger.getClientRects().length && (!marker || onMap) ? trigger : fallback;
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      }),
    );
  }
  function choose(id: string, trigger?: HTMLElement) {
    if (!selected || trigger) {
      lastFocus.current =
        trigger ??
        (document.activeElement instanceof HTMLElement &&
        document.activeElement.closest(".leaflet-marker-icon")
          ? document.activeElement
          : null);
      returnList.current = showList;
    }
    setSheet(true);
    setSelected(id);
    setShowList(false);
    setPicking(false);
    setLegend(false);
    setError("");
  }
  useEffect(() => {
    if (!selected || showList) return;
    root.current
      ?.querySelector<HTMLElement>('.place-strip [aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    root.current?.querySelector<HTMLElement>(".map-space")?.scrollIntoView({ block: "nearest" });
    root.current
      ?.querySelector<HTMLButtonElement>(".details [aria-label='Close details']")
      ?.focus({ preventScroll: true });
  }, [selected, showList]);
  function pick(point: Point) {
    if (!inKarachi(point)) return setError("Choose a point inside the Karachi demo area.");
    setShowList(false);
    setOrigin(point);
    setError("");
    setSelected("");
    setPicking(false);
  }
  function reset() {
    setCondition("");
    setSort("Recommended");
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
      className={[
        "explorer",
        expanded ? "wide-map" : "",
        showList ? "list-mode" : "",
        current ? "has-selection" : "",
      ].join(" ")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (selected) close();
          else setExpanded(false);
          setLegend(false);
          setPicking(false);
          setError("");
        }
      }}
    >
      <div className="row between overview-title">
        <div>
          <h1>City overview</h1>
          <small className="scope-note">Karachi · Citywide totals</small>
        </div>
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
          animated
          loading={!dataError}
          icon={Droplet}
          tone="blue"
          label="Water stations"
          value={ready ? waterPoints.length : undefined}
          detail={waterPoints.filter(available).length + " fresh & open"}
        />
        <Metric
          animated
          loading={!dataError}
          icon={Umbrella}
          tone="teal"
          label="Shade points"
          value={ready ? shadePoints.length : undefined}
          detail={shadePoints.filter(available).length + " fresh & open"}
        />
        <Metric
          animated
          loading={!dataError}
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
          animated
          loading={!dataError}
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
            <div className="row wrap">
              <button
                className="plain expand-map"
                aria-pressed={expanded}
                onClick={() => {
                  setExpanded(!expanded);
                  setShowList(false);
                }}
              >
                {expanded ? "Exit map" : "Expand"}
              </button>
              <button className="plain" onClick={reset}>
                <RotateCcw size={15} />
                Reset
              </button>
              <Glide className="view-switch" selected={showList ? "list" : "map"}>
                <button aria-pressed={!showList} aria-label="Show map" onClick={() => setShowList(false)}>
                  <Map size={15} />
                  Map
                </button>
                <button
                  aria-pressed={showList}
                  aria-label={`View list (${results.length})`}
                  onClick={() => setShowList(true)}
                >
                  <List size={15} />
                  List ({results.length})
                </button>
              </Glide>
            </div>
          </div>
          <div className="map-search">
            {host &&
              createPortal(
                <RevealSearch
                  value={query}
                  change={(v) => {
                    setQuery(v);
                    setSelected("");
                  }}
                  results={results}
                  select={(id) => choose(id, host.querySelector("button") ?? undefined)}
                />,
                host,
              )}
            {query && (
              <button className="query-chip" onClick={() => setQuery("")}>
                <span>{query}</span>
                <X size={14} />
              </button>
            )}
            <Locate onPoint={pick} />
            <label className="row fresh-switch">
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
          </div>
          {filters.includes("Waste") && (
            <AnimatedDisclosure className="waste-filters" label="Waste filters">
              <label>
                Status
                <CustomSelect
                  value={wasteStatus}
                  onChange={(e) => {
                    setWasteStatus(e.target.value);
                    setSelected("");
                  }}
                >
                  <option>Active</option>
                  <option>Resolved</option>
                </CustomSelect>
              </label>
              <label>
                Category
                <CustomSelect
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
                </CustomSelect>
              </label>
              <label>
                Severity
                <CustomSelect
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
                </CustomSelect>
              </label>
            </AnimatedDisclosure>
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
                data-expanded={sheet}
                onTouchStart={(e) => {
                  swipeStart.current =
                    e.currentTarget.scrollTop === 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
                }}
                onTouchEnd={(e) => {
                  if (swipeStart.current !== null) {
                    const delta = e.changedTouches[0].clientY - swipeStart.current;
                    if (delta > 60) {
                      if (sheet) setSheet(false);
                      else close();
                    } else if (delta < -60) setSheet(true);
                  }
                  swipeStart.current = null;
                }}
                aria-label="Selected place"
                aria-live="polite"
              >
                <div className="row between">
                  <h2>{current.name}</h2>
                  <button
                    className="plain sheet-toggle"
                    aria-expanded={sheet}
                    onClick={() => setSheet(!sheet)}
                  >
                    {sheet ? "Less" : "More"}
                  </button>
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
                    <Link
                      className="btn"
                      href="/trip"
                      onClick={() => setDestination(waterStatus(camp) === "Available" ? camp : undefined)}
                    >
                      <Route size={18} />
                      {waterStatus(camp) === "Available" ? "Plan a trip" : "Find other water"}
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
        {!showList && (
          <Handoff kind="stations" loading={!ready && !dataError}>
            {results.length > 0 && (
              <StationStrip>
                {results.map((item) => {
                  const Icon = icons[item.layer];
                  return (
                    <button
                      key={item.id}
                      aria-label={"Inspect " + item.name}
                      aria-pressed={item.id === current?.id}
                      onClick={(e) => choose(item.id, e.currentTarget)}
                    >
                      <span className={"place-icon " + item.layer}>
                        <Icon size={17} />
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {metres(distance(origin ?? eastCenter, item.point))} ·{" "}
                          {item.detail?.split(" · ")[0] ?? item.area}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </StationStrip>
            )}
          </Handoff>
        )}
      </section>
      <aside className="insights">
        <Handoff kind="weather" loading={live?.data.weather.status === "loading" && !live.data.weather.data}>
          <WeatherCard />
        </Handoff>
        {ready ? (
          <>
            <StationChart camps={camps} />
            <div className="panel city-resources">
              <Resources camps={camps} />
            </div>
          </>
        ) : (
          <Handoff kind="charts" loading={!dataError}>
            <DataNotice loading={!dataError}>
              {dataError ? "Station chart unavailable" : "Loading stations…"}
            </DataNotice>
          </Handoff>
        )}
      </aside>
      {ready && camps.length > 0 && <Coverage camps={camps} origin={origin} />}
      <section className="directory panel">
        <div className="row between wrap">
          <h2 tabIndex={-1} aria-live="polite">
            <Count value={results.length} /> nearby {results.length === 1 ? "place" : "places"}
          </h2>
          <div className="directory-tools">
            <Choice
              id="place-status"
              label="Status"
              value={condition || "All places"}
              options={Array.from(
                new Set(["All places", ...camps.map(status), ...(condition ? [condition] : [])]),
              )}
              update={(v) => setCondition(v === "All places" ? "" : v)}
            />
            <Choice
              id="place-sort"
              label="Sort by"
              value={sort}
              options={["Recommended", "Name", "Distance"]}
              update={setSort}
            />
          </div>
          <small>Straight-line from {origin ? "your pin" : "PECHS"} · Fresh checks under {freshMinutes} min</small>
        </div>
        {live && !results.length && live.data.relief.status === "loading" && (
          <Handoff loading kind="stations">
            {null}
          </Handoff>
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
                      data-place={item.id}
                      onClick={(e) => choose(item.id, e.currentTarget)}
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

function Coverage({ camps, origin }: { camps: ReturnType<typeof stationTotals>["camps"]; origin?: Point }) {
  const [km, setKm] = useState(6);
  const series = Array.from({ length: 7 }, (_, i) => {
    const within = camps.filter((c) => distance(origin ?? eastCenter, c.point) <= ((i * km) / 6) * 1000);
    return {
      range: (i * km) / 6,
      water: within.filter((c) => c.water).length,
      shade: within.filter((c) => c.shade).length,
    };
  });
  const max = Math.max(1, ...series.flatMap((s) => [s.water, s.shade]));
  return (
    <section className="panel coverage">
      <div className="row wrap between">
        <h2>Station coverage</h2>
        <Glide selected={String(km)}>
          {[6, 12].map((k) => (
            <button key={k} aria-pressed={km === k} onClick={() => setKm(k)}>
              {k} km
            </button>
          ))}
        </Glide>
      </div>
      <small>Stations within each radius of {origin ? "your pin" : "PECHS"} · All check times</small>
      <div className="plot" key={km}>
        <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden>
          {(["water", "shade"] as const).map((key) => {
            const points = series.map((s, i) => i * 100 + "," + (98 - (94 * s[key]) / max)).join(" ");
            return (
              <g key={key} color={key === "water" ? "var(--chart-blue)" : "var(--chart-teal)"}>
                {key === "water" && (
                  <polygon points={"0,100 " + points + " 600,100"} fill="currentColor" opacity=".12" />
                )}
                <polyline
                  pathLength="1"
                  points={points}
                  stroke="currentColor"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              </g>
            );
          })}
        </svg>
        {series.map((s, i) => (
          <div
            key={i}
            style={{ left: (i * 100) / 6 + "%" }}
            tabIndex={0}
            aria-label={s.range + " km, " + s.water + " water, " + s.shade + " shade"}
          >
            <small>{s.range} km</small>
            <span>
              {s.water} water · {s.shade} shade
            </span>
          </div>
        ))}
      </div>
      <div className="row">
        <strong>{series[6].water} water</strong>
        <strong>{series[6].shade} shade</strong> within {km} km
      </div>
    </section>
  );
}
