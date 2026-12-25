"use client";

import { ArrowDownUp } from "lucide-react";
import { SearchBox } from "./Controls";
import { rankWater, waterStatus } from "@/lib/engine/stations";
import { Glide } from "./Motion";
import { useMemo, useRef, useState } from "react";
import { getTripRoute } from "@/lib/routing";
import type { RouteResponse } from "@/lib/types";
import { usePreview } from "./demo/Preview";
import { checkLabel, distance, inKarachi, metres, type Point } from "./demo/fixtures";
import { Locate, Weather } from "./Shared";
import { MapLoader } from "./MapLoader";
import { ScreenHeading } from "./ScreenHeading";
import { ReminderControls } from "./Reminder";

import { developmentSampleRoadTrip, developmentSampleTrip } from "@/lib/fixtures/development";
import { getRouteProximity } from "@/lib/engine/trip";

export function TripPlanner({ routingConfigured }: { routingConfigured: boolean }) {
  const { destination, camps, weather } = usePreview();
  const [from, setFrom] = useState<Point>();
  const [endpoint, setTo] = useState(destination?.point);
  const [stationId, setStationId] = useState(destination?.id);
  const [search, setSearch] = useState("");
  const [fit, setFit] = useState(0);
  const selectedStation = camps.find((c) => c.id === stationId);
  const invalid =
    stationId &&
    (!selectedStation ||
      waterStatus(selectedStation) !== "Available" ||
      !endpoint ||
      distance(endpoint, selectedStation.point) >= 1);
  const to = invalid ? undefined : endpoint;
  const [target, setTarget] = useState("Start");
  const [mode, setMode] = useState("Walk");
  const sample = mode === "Road" ? developmentSampleRoadTrip : developmentSampleTrip;
  const errorRef = useRef<HTMLParagraphElement>(null);
  const [rider, setRider] = useState(false);
  const [geometry, setRoute] = useState<RouteResponse>();
  const [loading, setLoading] = useState(false);
  const routeRequest = useRef(0);
  const route = invalid ? undefined : geometry;
  const example = route?.source === "demo";
  const line = useMemo(() => route?.geometry.coordinates.map(([lng, lat]): Point => [lat, lng]), [route]);
  const [error, setError] = useState("");
  const [nearbyPoint, setNearbyPoint] = useState<Point>();
  const [selectedPoint, setSelectedPoint] = useState<Point>();
  const nearbyPanel = useRef<HTMLDivElement>(null);
  const waterStations = camps.filter((camp) => camp.water === true);
  const anchor = nearbyPoint ?? from ?? to;
  const options = camps.filter((c) =>
    (c.name + " " + c.area).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const { confirmed, other } = rankWater(
    options.map((camp) => ({ camp, distanceM: anchor ? distance(anchor, camp.point) : undefined })),
  );
  const nearby = [...confirmed, ...other];
  const routeCandidates = camps
    .flatMap((camp) => {
      const proximity =
        route && getRouteProximity({ lat: camp.point[0], lng: camp.point[1] }, route.geometry.coordinates);
      return proximity && proximity.offsetM <= 300 ? [{ camp, ...proximity }] : [];
    })
    .sort((a, b) => a.distanceAlongM - b.distanceAlongM || a.offsetM - b.offsetM);
  const stops = routeCandidates.filter(({ camp }) => waterStatus(camp) === "Available").slice(0, 3);
  const additional = routeCandidates.filter(({ camp }) => !stops.some((stop) => stop.camp.id === camp.id));
  const pins = [from, to].filter((point): point is Point => !!point);

  function clearRoute() {
    routeRequest.current += 1;
    setLoading(false);
    setRoute(undefined);
  }

  async function plan(start = from, end = to) {
    if (!start || !end) return;
    const request = ++routeRequest.current;
    setError("");
    setRoute(undefined);
    setLoading(true);
    const result = await getTripRoute({
      from: [start[1], start[0]],
      to: [end[1], end[0]],
      mode: mode === "Road" ? "road" : "walk",
    });
    if (request !== routeRequest.current) return;
    setLoading(false);
    if (result.ok) setRoute(result.data);
    else setError(result.error.message);
  }

  function rejectPoint(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" }));
  }
  function pick(point: Point, field = target, edit = false) {
    if (!inKarachi(point)) return rejectPoint("Choose a point in the Karachi demo area.");
    const match = camps.find((c) => distance(c.point, point) < 1);
    if (field === "Destination" && match && waterStatus(match) !== "Available")
      return rejectPoint(match.name + " · " + waterStatus(match) + ". Choose another water stop.");
    const other = example && !edit ? undefined : field === "Start" ? to : from;
    if (other && distance(other, point) < 1) return rejectPoint("Choose two different points.");
    if (example && !edit) {
      setFrom(undefined);
      setTo(undefined);
      setStationId(undefined);
    }
    clearRoute();
    setNearbyPoint(undefined);
    setSelectedPoint(point);
    setError("");
    if (field === "Start") {
      setFrom(point);
      setTarget("Destination");
    } else {
      setStationId(match?.id);
      setTo(point);
    }
    if (edit && routingConfigured && (loading || (route && !example))) {
      void plan(field === "Start" ? point : from, field === "Destination" ? point : to);
    } else if (edit && example) {
      setError("The sample only follows its original pins. Reload the sample to restore it.");
    }
  }
  function name(point?: Point) {
    if (!point) return "Select a point";
    return camps.find((camp) => distance(point, camp.point) < 1)?.name ?? "Custom pin";
  }
  function swap() {
    if (!from && !to) return;
    const next = camps.find((c) => from && distance(c.point, from) < 1);
    if (next && waterStatus(next) !== "Available")
      return rejectPoint(next.name + " · " + waterStatus(next) + ". Choose another water stop.");
    clearRoute();
    setFrom(to);
    setTo(from);
    setStationId(next?.id);
    setError("");
    setTarget(to ? "Destination" : "Start");
    setSelectedPoint(to);
    setNearbyPoint(undefined);
    setSearch("");
  }
  function loadSample() {
    clearRoute();
    const { from, to } = sample.request;
    setNearbyPoint(undefined);
    setTarget("Start");
    setSelectedPoint([from[1], from[0]]);
    setFrom([from[1], from[0]]);
    setStationId(undefined);
    setTo([to[1], to[0]]);
    setError("");
    setRoute(sample.route);
  }

  return (
    <>
      <ScreenHeading section="Heat Relief" title="Trip planner" />
      <div className="split planner">
        <section className="stack">
          <Glide selected={mode}>
            {["Walk", "Road"].map((value) => (
              <button
                key={value}
                aria-pressed={mode === value}
                onClick={() => {
                  if (mode === value) return;
                  setMode(value);
                  clearRoute();
                  setError("");
                  setRider(false);
                }}
              >
                {value}
              </button>
            ))}
          </Glide>
          {mode === "Road" && (
            <label className="row fresh-switch">
              <input type="checkbox" checked={rider} onChange={(e) => setRider(e.target.checked)} />
              Rider mode · Car-based road estimate
            </label>
          )}
          <p>Choose a field, then tap the map or select a Karachi landmark.</p>
          {["Start", "Destination"].map((field, index) => (
            <button
              key={field}
              className="point-choice"
              aria-pressed={field === target}
              onClick={() => {
                setTarget(field);
                setSelectedPoint(index ? to : from);
              }}
            >
              <span>{field}</span>
              <strong>{name(index ? to : from)}</strong>
              {(index ? to : from)?.map((value) => value.toFixed(6)).join(", ")}
            </button>
          ))}
          <button className="plain row swap" disabled={!from && !to} onClick={swap}>
            <ArrowDownUp size={16} />
            Swap locations
          </button>
          <label className="field">
            {target} landmark
            <select
              value=""
              onChange={(e) => {
                const camp = camps.find((item) => item.id === e.target.value);
                if (camp) pick(camp.point);
              }}
            >
              <option value="">Select landmark</option>
              {camps.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.name}
                </option>
              ))}
            </select>
          </label>
          <Locate onPoint={pick} />
          <button
            className="btn"
            disabled={!from && !to}
            onClick={() => {
              const point = selectedPoint ?? (target === "Destination" ? (to ?? from) : (from ?? to));
              if (!point) return;
              setSearch("");
              setNearbyPoint(point);
              nearbyPanel.current?.scrollIntoView({
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
                block: "start",
              });
            }}
          >
            Find nearby water
          </button>
          <small>
            Choose a landmark or drop a start pin to find water nearby. Distances are straight-line estimates.
          </small>
          {invalid && (
            <p role="alert">
              Destination unavailable ·{" "}
              {!selectedStation
                ? "Station removed"
                : waterStatus(selectedStation) === "Available"
                  ? "Location changed"
                  : waterStatus(selectedStation)}
              . Choose another stop.
            </p>
          )}
          {error && (
            <p ref={errorRef} className="feedback error" role="alert">
              {error}
            </p>
          )}
          {from && to && (
            <p>
              {metres(distance(from, to))} straight-line ·{" "}
              {mode === "Road" ? "Car profile" : "Walking profile"}
            </p>
          )}
          {routingConfigured ? (
            <>
              <small>The selected pins are sent to OpenRouteService when you request a route.</small>
              <button className="btn" disabled={!from || !to || loading} onClick={() => void plan()}>
                {loading ? "Finding route…" : "Find route"}
              </button>
            </>
          ) : (
            <p>Live routing is unavailable here. The {sample.name} uses fixed example pins.</p>
          )}
          <button className="btn outline" onClick={loadSample}>
            Load sample trip
          </button>
          {rider && (
            <p className="caution p-3">
              Stop before using your phone. Choose a water break reminder for the ride.
            </p>
          )}
          <p>Carry drinking water and plan stops in shade. Take breaks before you feel exhausted.</p>
          {weather?.band && !weather.isStale && ["danger", "extreme_danger"].includes(weather.band) && (
            <p className="caution p-3">
              High modeled heat stress. Consider rescheduling strenuous outdoor activity.
            </p>
          )}
          <ReminderControls />
        </section>
        <section className="stack">
          <MapLoader
            citywide
            recenter={fit}
            selected={stationId}
            onSelect={(id) => {
              const c = camps.find((item) => item.id === id);
              if (c) pick(c.point);
            }}
            items={waterStations
              .filter((c) => options.includes(c))
              .map((camp) => ({
                ...camp,
                detail: waterStatus(camp) + " · " + checkLabel(camp),
                inactive: waterStatus(camp) !== "Available",
                layer: "Water",
              }))}
            route={line}
            pins={pins}
            pinLabels={from ? ["A", "B"] : ["B"]}
            focus={to ?? from}
            onPin={pick}
            onPinMove={(index, point) => pick(point, index === 0 && from ? "Start" : "Destination", true)}
          />
          {line && (
            <button className="btn outline" onClick={() => setFit((n) => n + 1)}>
              Fit route
            </button>
          )}
          <Weather />
          {line && from && to && (
            <div className="route-snaps">
              {[from, to].map((point, index) => {
                const offset = distance(point, line[index ? line.length - 1 : 0]);
                return (
                  <span key={index}>
                    {index ? "B" : "A"} ·{" "}
                    {offset < 2 ? "On route" : "Snapped " + metres(offset) + " to the route"}
                  </span>
                );
              })}
            </div>
          )}
          <div ref={nearbyPanel} className="panel stack" aria-label="Nearby water stations">
            <h2>
              {nearbyPoint
                ? "Water stations near your selected location"
                : from
                  ? "Water stations nearest your start"
                  : to
                    ? "Water stations nearest your destination"
                    : "Water stations in Karachi"}
            </h2>
            <SearchBox label="Filter stations by name or area" value={search} onChange={setSearch} />
            <small>
              {anchor
                ? "Up to three nearest confirmed stations · Straight-line estimates"
                : "Select a start to sort by distance"}
            </small>
            <span className="sr-only" role="status">
              {confirmed.length} confirmed results shown. {other.length} unavailable or uncertain.
            </span>
            {!confirmed.length && <p>No confirmed water here. Try another area or check again later.</p>}
            {nearby.map(({ camp, distanceM }, index) => {
              const reason = waterStatus(camp);
              const same = from && distance(from, camp.point) < 1;
              return (
                <div className="entry station-option" data-active={stationId === camp.id} key={camp.id}>
                  {index === confirmed.length && <h3>Unavailable or uncertain</h3>}
                  <strong>{camp.name}</strong>
                  <small id={"check-" + camp.id}>
                    {distanceM === undefined ? camp.area : metres(distanceM) + " from your pin"} · {reason} ·{" "}
                    {checkLabel(camp)}
                    {camp.record?.isDemo && " · Demo station"}
                    {same && " · Current start. Select a different destination."}
                  </small>
                  {reason === "Available" && (
                    <button
                      className="btn outline"
                      disabled={!!same}
                      aria-describedby={"check-" + camp.id}
                      aria-label={"Use as destination — " + camp.name}
                      onClick={() => pick(camp.point, "Destination")}
                    >
                      Use as destination
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {route && (
            <>
              <h2>{example ? "Sample water stops" : "Water stops near the route"}</h2>
              <p>
                {route.attribution} · {metres(route.distanceM)} · About {Math.round(route.durationS / 60)}{" "}
                minutes · {route.profile === "driving-car" ? "Car-based road estimate" : "Walking estimate"}.
                Street access and detours are unverified.
              </p>
              {!stops.length && (
                <p>No confirmed stops within 300 m of this route. Check other locations before travelling.</p>
              )}
              {stops.map(({ camp, offsetM, distanceAlongM }) => (
                <div key={camp.id} className="entry">
                  <h3>{camp.name}</h3>
                  <small>
                    {metres(distanceAlongM)} along route · {metres(offsetM)} from the line ·{" "}
                    {checkLabel(camp)}
                    {camp.record?.isDemo && " · Demo station"}
                  </small>
                </div>
              ))}
              {additional.length > 0 && <h3>Other stations along the route</h3>}
              {additional.map(({ camp, offsetM, distanceAlongM }) => (
                <div className="entry" key={camp.id}>
                  <h3>{camp.name}</h3>
                  <small>
                    {metres(distanceAlongM)} along route · {metres(offsetM)} from the line ·{" "}
                    {waterStatus(camp)} · {checkLabel(camp)}
                    {camp.record?.isDemo && " · Demo station"}
                  </small>
                </div>
              ))}
            </>
          )}
        </section>
      </div>
    </>
  );
}
