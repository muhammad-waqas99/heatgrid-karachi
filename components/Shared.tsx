"use client";

import Link from "next/link";
import { useState } from "react";
import { usePreview } from "./demo/Preview";
import { CircleCheck, Clock3, LocateFixed, Sun, ChevronRight } from "lucide-react";
import { inKarachi, type Point, status, type Station } from "./demo/fixtures";

export function Locate({ onPoint }: { onPoint: (point: Point) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function locate() {
    setError("");
    if (!window.isSecureContext || !navigator.geolocation) return setError("Location unavailable. Pick a point manually.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        const point: Point = [coords.latitude, coords.longitude];
        if (!inKarachi(point))
          return setError("Outside the Karachi demo area. Pick a point manually.");
        onPoint(point);
      },
      () => {
        setBusy(false);
        setError("Location unavailable. Pick a point manually.");
      },
      { timeout: 12000, maximumAge: 0, enableHighAccuracy: true },
    );
  }
  return (
    <div className="locate">
      <button className="plain" onClick={locate} type="button" disabled={busy}>
        <LocateFixed size={17} />
        {busy ? "Locating…" : "Use my location"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function resourceLabel(value: boolean | null) {
  return value === null ? "unknown" : value ? "available" : "unavailable";
}

export function Weather() {
  const { weather, clock, live } = usePreview();
  if (!weather || weather.tempC === null)
    return (
      <Link className="weather weather-unavailable" href="/safety">
        <Sun size={24} />
        <span>
          {live?.data.weather.status === "loading" ? "Loading weather…" : "Weather unavailable"}
        </span>
      </Link>
    );
  const age = weather.modelTime
    ? Math.floor((clock - Date.parse(weather.modelTime)) / 60000)
    : null;
  return (
    <Link className="weather" data-source={weather.source} href="/safety">
      <Sun size={32} strokeWidth={2.2} />
      <span>
        <b>{weather.tempC}°C</b> <strong>Karachi</strong>
        <small>
          {weather.source === "demo" ? "Sample" : "Open-Meteo"}
          {age === null ? " · Model time unknown" : " · " + age + " min ago"}
          {weather.feelsC === null ? "" : " · Feels like " + weather.feelsC + "°C"}
          {weather.rhPct === null ? "" : " · Humidity " + weather.rhPct + "%"}
        </small>
        {!weather.isStale && age !== null && age >= 0 && age <= 30 && weather.heatIndexC !== null ? (
          <small>
            Heat index in shade {weather.heatIndexC.toFixed(1)}°C ·{" "}
            <em>{weather.band?.replaceAll("_", " ")}</em>
          </small>
        ) : (
          <small>Weather out of date</small>
        )}
      </span>
      <span className="weather-guide">
        <span>Heat safety</span> <ChevronRight size={16} />
      </span>
    </Link>
  );
}

export function Availability({ camp }: { camp: Station }) {
  const label = status(camp);
  return (
    <span className={"status " + (label === "Open" ? "good" : "caution")}>
      {label === "Open" ? <CircleCheck size={14} /> : <Clock3 size={14} />}
      {label}
    </span>
  );
}
