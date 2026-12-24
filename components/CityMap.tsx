"use client";

import { useState } from "react";
import Link from "next/link";
import {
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
  checkLabel,
  center,
  distance,
  inKarachi,
  metres,
  stamp,
  type Layer,
  type Point,
} from "./demo/fixtures";
import { Availability, Locate, Weather } from "./Shared";

const icons = { Water: Droplet, Shade: Umbrella, Waste: TriangleAlert, Cleanups: CalendarDays };
const layers = Object.keys(icons) as Layer[];

export function CityMap() {
  const { camps, events, issues, setDestination } = usePreview();
  const [filters, setFilters] = useState<Layer[]>(["Water", "Shade"]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [origin, setOrigin] = useState<Point>();
  const [showList, setShowList] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [fresh, setFresh] = useState(false);
  const items: MapItem[] = [];
  for (const camp of camps) {
    const water = filters.includes("Water") && camp.water;
    const shade = filters.includes("Shade") && camp.shade;
    if ((!water && !shade) || (fresh && !available(camp))) continue;
    items.push({ ...camp, layer: water ? "Water" : "Shade", inactive: !available(camp) });
  }
  if (filters.includes("Waste")) {
    for (const report of issues) {
      if (["Verified", "Scheduled"].includes(report.status))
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
    .filter((item) =>
      (item.name + " " + item.area).toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(a.inactive ?? false) - Number(b.inactive ?? false) ||
        distance(origin ?? center, a.point) - distance(origin ?? center, b.point) ||
        a.id.localeCompare(b.id),
    );
  const current = results.find((item) => item.id === selected);
  const camp = camps.find((item) => item.id === current?.id);
  const issue = issues.find((item) => item.id === current?.id);
  const event = events.find((item) => item.id === current?.id);

  function pick(point: Point) {
    if (!inKarachi(point)) return setError("Choose a point within the Karachi demo area.");
    setOrigin(point);
    setError("");
    setSelected("");
    setPicking(false);
  }
  function reset() {
    setFilters(["Water", "Shade"]);
    setQuery("");
    setFresh(false);
    setSelected("");
    setPicking(false);
    setOrigin(undefined);
    setError("");
  }
  function toggle(layer: Layer) {
    setFilters(
      filters.includes(layer) ? filters.filter((value) => value !== layer) : [...filters, layer],
    );
    setSelected("");
  }

  return (
    <div className={"explorer " + (showList ? "list-mode" : "")}>
      <div className="finder">
        <div className="finder-title">
          <h1>Find relief</h1>
          <button className="plain" onClick={reset}>
            Reset
          </button>
        </div>
        <label className="search">
          <Search size={20} />
          <input
            type="search"
            aria-label="Search places and areas"
            placeholder="Search places or areas"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected("");
            }}
          />
        </label>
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
        <div className="row between mobile-switch">
          <button aria-pressed={!showList} onClick={() => setShowList(false)}>
            <Map size={16} />
            Map
          </button>
          <button aria-pressed={showList} onClick={() => setShowList(true)}>
            <List size={16} />
            List ({results.length})
          </button>
          <button onClick={reset}>Reset</button>
        </div>
      </div>
      <div className="map-space">
        <MapLoader
          items={results}
          focus={current?.point ?? origin ?? (query ? results[0]?.point : center)}
          selected={selected}
          pins={origin ? [origin] : []}
          onSelect={picking ? undefined : setSelected}
          onPin={picking ? pick : undefined}
        />
        <div className="map-tools">
          <Locate onPoint={pick} />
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
                : "No matches. Change the search or layers.")}
          </p>
        )}
        <span className="demo-map">Simulated data</span>
      </div>
      <div className="directory">
        <Weather />
        <div className="row between directory-title">
          <h2 aria-live="polite">{results.length} places</h2>
          <label className="row">
            <input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} />
            Fresh stations only
          </label>
        </div>
        <small>Straight-line from {origin ? "your pin" : "central Karachi"} · Demo data</small>
        <div className="results">
          {!results.length && (
            <p role="status">
              No places match.{" "}
              <button className="plain" onClick={reset}>
                Reset filters
              </button>
            </p>
          )}
          {results.map((item) => {
            const Icon = icons[item.layer];
            const station = camps.find((value) => value.id === item.id);
            return (
              <button
                key={item.id}
                className="result"
                aria-pressed={item.id === selected}
                onClick={() => {
                  setSelected(item.id);
                  setShowList(false);
                  setPicking(false);
                }}
              >
                <span className={"place-icon " + item.layer}>
                  <Icon size={21} />
                </span>
                <span className="result-info">
                  <strong>{item.name}</strong>
                  <small>{item.area}</small>
                  <span className="row">
                    {station ? (
                      <>
                        <Availability camp={station} />
                        <small>{checkLabel(station)}</small>
                      </>
                    ) : (
                      item.layer
                    )}
                  </span>
                </span>
                <span className="distance">
                  {metres(distance(origin ?? center, item.point))}
                  <ChevronRight size={17} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {current && (
        <section className="details" aria-label="Selected place" aria-live="polite">
          <div className="row between">
            <h2>{current.name}</h2>
            <button
              className="icon-button"
              aria-label="Close details"
              onClick={() => setSelected("")}
            >
              <X />
            </button>
          </div>
          <p>
            {current.area} · {metres(distance(origin ?? center, current.point))} straight-line
          </p>
          {camp && (
            <>
              <div className="row wrap">
                <Availability camp={camp} />
                {camp.water && (
                  <span className="row">
                    <Droplet size={18} />
                    Water
                  </span>
                )}
                {camp.shade && (
                  <span className="row">
                    <Umbrella size={18} />
                    Shade
                  </span>
                )}
              </div>
              <small>
                {camp.hours} · {checkLabel(camp)} · Simulated
              </small>
              {!available(camp) && <p>Check availability before visiting.</p>}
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
  );
}
