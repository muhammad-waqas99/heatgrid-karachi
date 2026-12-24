"use client";

import { useState } from "react";
import { usePreview } from "./demo/Preview";
import { available, checkLabel, distance, inKarachi, metres, type Point } from "./demo/fixtures";
import { Locate, Weather } from "./Shared";
import { MapLoader } from "./MapLoader";
import { ScreenHeading } from "./ScreenHeading";
import { ReminderControls } from "./Reminder";

import { developmentSampleTrip } from "@/lib/fixtures/development";
import { getRouteProximity } from "@/lib/engine/trip";

const { route, name: sampleName } = developmentSampleTrip;
const sample = route.geometry.coordinates.map(([lng, lat]): Point => [lat, lng]);

export function TripPlanner() {
  const { destination, camps } = usePreview();
  const [from, setFrom] = useState<Point>();
  const [to, setTo] = useState(destination?.point);
  const [target, setTarget] = useState("Start");
  const [mode, setMode] = useState("Walk");
  const [rider, setRider] = useState(false);
  const [example, setExample] = useState(false);
  const [error, setError] = useState("");
  const stops = camps
    .filter((camp) => camp.water === true && available(camp))
    .flatMap((camp) => {
      const [lat, lng] = camp.point;
      const proximity = getRouteProximity({ lat, lng }, route.geometry.coordinates);
      return proximity && proximity.offsetM <= 300 ? [{ camp, ...proximity }] : [];
    })
    .sort((a, b) =>
      a.distanceAlongM - b.distanceAlongM || a.offsetM - b.offsetM || a.camp.id.localeCompare(b.camp.id),
    )
    .slice(0, 3);
  const pins = [from, to].filter((point): point is Point => !!point);

  function pick(point: Point) {
    if (!inKarachi(point)) return setError("Choose a point in the Karachi demo area.");
    const other = example ? undefined : target === "Start" ? to : from;
    if (other && distance(other, point) < 1) return setError("Choose two different points.");
    if (example) {
      setFrom(undefined);
      setTo(undefined);
    }
    setExample(false);
    setError("");
    if (target === "Start") {
      setFrom(point);
      setTarget("Destination");
    } else setTo(point);
  }
  function name(point?: Point) {
    if (!point) return "Select a point";
    return camps.find((camp) => distance(point, camp.point) < 1)?.name ?? "Custom pin";
  }
  function loadSample() {
    setFrom(sample[0]);
    setTo(sample[sample.length - 1]);
    setError("");
    setMode("Walk");
    setRider(false);
    setExample(true);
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
                  if (value === "Road" && example) {
                    setExample(false);
                    setFrom(undefined);
                    setTo(undefined);
                  }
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
              onClick={() => setTarget(field)}
            >
              <span>{field}</span>
              <strong>{name(index ? to : from)}</strong>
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
          {error && <p role="alert">{error}</p>}
          {from && to && (
            <p>
              {metres(distance(from, to))} straight-line ·{" "}
              {mode === "Road" ? "Car profile" : "Walking profile"}
            </p>
          )}
          <p>
            Live routing is offline. Load the {sampleName} to replace both pins with a fixed
            example.
          </p>
          <button className="btn" onClick={loadSample}>
            Load sample trip
          </button>
          {rider && (
            <p className="caution p-3">
              Stop before using your phone. Choose a water break reminder for the ride.
            </p>
          )}
          <ReminderControls />
        </section>
        <section className="stack">
          <Weather />
          <MapLoader
            east={!example}
            citywide
            items={example ? stops.map(({ camp }) => ({ ...camp, layer: "Water" })) : []}
            route={example ? sample : undefined}
            pins={pins}
            pinLabels={from ? ["A", "B"] : ["B"]}
            focus={to ?? from}
            onPin={pick}
          />
          {example && (
            <>
              <h2>Sample water stops</h2>
              <p>
                {route.attribution} · {metres(route.distanceM)} · About{" "}
                {Math.round(route.durationS / 60)} minutes. Street access and detours are
                unverified.
              </p>
              {!stops.length && <p>No confirmed stops on this sample.</p>}
              {stops.map(({ camp, offsetM }) => (
                <div key={camp.id} className="entry">
                  <h3>{camp.name}</h3>
                  <small>
                    {metres(offsetM)} from the sample line · {checkLabel(camp)}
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
