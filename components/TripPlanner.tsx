"use client";

import { useMemo, useRef, useState } from "react";
import { getTripRoute } from "@/lib/routing";
import type { RouteResponse } from "@/lib/types";
import { usePreview } from "./demo/Preview";
import { available, checkLabel, distance, inKarachi, metres, type Point } from "./demo/fixtures";
import { Locate, Weather } from "./Shared";
import { MapLoader } from "./MapLoader";
import { ScreenHeading } from "./ScreenHeading";
import { ReminderControls } from "./Reminder";

import { developmentSampleRoadTrip, developmentSampleTrip } from "@/lib/fixtures/development";
import { getRouteProximity } from "@/lib/engine/trip";

export function TripPlanner({ routingConfigured }: { routingConfigured: boolean }) {
  const { destination, camps, weather } = usePreview();
  const [from, setFrom] = useState<Point>();
  const [to, setTo] = useState(destination?.point);
  const [target, setTarget] = useState("Start");
  const [mode, setMode] = useState("Walk");
  const sample = mode === "Road" ? developmentSampleRoadTrip : developmentSampleTrip;
  const [rider, setRider] = useState(false);
  const [route, setRoute] = useState<RouteResponse>();
  const [loading, setLoading] = useState(false);
  const routeRequest = useRef(0);
  const example = route?.source === "demo";
  const line = useMemo(() => route?.geometry.coordinates.map(([lng, lat]): Point => [lat, lng]), [route]);
  const [error, setError] = useState("");
  const [nearbyPoint, setNearbyPoint] = useState<Point>();
  const [selectedPoint, setSelectedPoint] = useState<Point>();
  const nearbyPanel = useRef<HTMLDivElement>(null);
  const waterStations = camps.filter((camp) => camp.water === true);
  const anchor = nearbyPoint ?? from ?? to;
  const nearby = waterStations
    .map((camp) => ({ camp, distanceM: anchor ? distance(anchor, camp.point) : undefined }))
    .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0) || a.camp.id.localeCompare(b.camp.id))
    .slice(0, 3);
  const routeCandidates = waterStations
    .flatMap((camp) => {
      const proximity = route && getRouteProximity({ lat: camp.point[0], lng: camp.point[1] }, route.geometry.coordinates);
      return proximity && proximity.offsetM <= 300 ? [{ camp, ...proximity }] : [];
    })
    .sort((a, b) => a.distanceAlongM - b.distanceAlongM || a.offsetM - b.offsetM)
    .slice(0, 6);
  const stops = camps
    .filter((camp) => camp.water === true && available(camp))
    .flatMap((camp) => {
      const [lat, lng] = camp.point;
      const proximity = route && getRouteProximity({ lat, lng }, route.geometry.coordinates);
      return proximity && proximity.offsetM <= 300 ? [{ camp, ...proximity }] : [];
    })
    .sort(
      (a, b) =>
        a.distanceAlongM - b.distanceAlongM || a.offsetM - b.offsetM || a.camp.id.localeCompare(b.camp.id),
    )
    .slice(0, 3);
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

  function pick(point: Point, field = target, edit = false) {
    if (!inKarachi(point)) return setError("Choose a point in the Karachi demo area.");
    const other = example && !edit ? undefined : field === "Start" ? to : from;
    if (other && distance(other, point) < 1) return setError("Choose two different points.");
    if (example && !edit) {
      setFrom(undefined);
      setTo(undefined);
    }
    clearRoute();
    setNearbyPoint(undefined);
    setSelectedPoint(point);
    setError("");
    if (field === "Start") {
      setFrom(point);
      setTarget("Destination");
    } else setTo(point);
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
  function loadSample() {
    clearRoute();
    const { from, to } = sample.request;
    setNearbyPoint(undefined);
    setSelectedPoint([from[1], from[0]]);
    setFrom([from[1], from[0]]);
    setTo([to[1], to[0]]);
    setError("");
    setRoute(sample.route);
  }

  return (
    <>
      <ScreenHeading section="Heat Relief" title="Trip planner" />
      <div className="split planner">
        <section className="stack">
          <div className="tabs">
            {["Walk", "Road"].map((value) => (
              <button
                key={value}
                aria-pressed={mode === value}
                onClick={() => {
                  setMode(value);
                  clearRoute();
                  setError("");
                  setRider(false);
                }}
              >
                {value}
              </button>
            ))}
          </div>
          {mode === "Road" && (
            <label className="row">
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
              const point = selectedPoint ?? (target === "Destination" ? to ?? from : from ?? to);
              if (!point) return;
              setNearbyPoint(point);
              nearbyPanel.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
            }}
          >
            Find nearby water
          </button>
          <small>Select a location, then find its three nearest water stations. No routing key is needed.</small>
          {error && <p role="alert">{error}</p>}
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
            items={waterStations.map((camp) => ({ ...camp, layer: "Water" }))}
            route={line}
            pins={pins}
            pinLabels={from ? ["A", "B"] : ["B"]}
            focus={to ?? from}
            onPin={pick}
            onPinMove={(index, point) => pick(point, index === 0 && from ? "Start" : "Destination", true)}
          />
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
          <div ref={nearbyPanel} className="panel stack" aria-label="Nearby water stations" aria-live="polite">
            <h2>{nearbyPoint ? "Water stations near your selected location" : from ? "Water stations nearest your start" : to ? "Water stations nearest your destination" : "Water stations in Karachi"}</h2>
            <p>Distances are straight-line estimates. Check availability before travelling.</p>
            {!nearby.length && <p>No water station records are available. Refresh the city data and try again.</p>}
            {nearby.map(({ camp, distanceM }) => (
              <div className="entry" key={camp.id}>
                <h3>{camp.name}</h3>
                <small>{distanceM === undefined ? camp.area : metres(distanceM) + " from your pin"} · {available(camp) ? "Available" : "Availability unconfirmed"} · {checkLabel(camp)}{camp.record?.isDemo && " · Demo station"}</small>
                <button className="btn outline" onClick={() => pick(camp.point, "Destination")}>Use as destination</button>
              </div>
            ))}
          </div>
          {route && (
            <>
              <h2>{example ? "Sample water stops" : "Water stops near the route"}</h2>
              <p>
                {route.attribution} · {metres(route.distanceM)} · About {Math.round(route.durationS / 60)}{" "}
                minutes · {route.profile === "driving-car" ? "Car-based road estimate" : "Walking estimate"}.
                Street access and detours are unverified.
              </p>
              {!stops.length && <p>No confirmed stops within 300 m of this route. Other recorded stations below need an availability check.</p>}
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
              {routeCandidates.filter(({ camp }) => !stops.some((stop) => stop.camp.id === camp.id)).map(({ camp, offsetM, distanceAlongM }) => (
                <div className="entry" key={camp.id}>
                  <h3>{camp.name}</h3>
                  <small>{metres(distanceAlongM)} along route · {metres(offsetM)} from the line · Availability unconfirmed · {checkLabel(camp)}{camp.record?.isDemo && " · Demo station"}</small>
                </div>
              ))}
            </>
          )}
        </section>
      </div>
    </>
  );
}
