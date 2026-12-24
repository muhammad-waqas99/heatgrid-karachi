"use client";

import Link from "next/link";
import { ArrowUpRight, Sun } from "lucide-react";
import { usePreview } from "./demo/Preview";

function Skyline() {
  return (
    <svg className="skyline" viewBox="0 0 222 128" aria-hidden="true">
      <circle cx="145" cy="66" r="59" fill="#ffb344" opacity=".14" />
      <circle cx="145" cy="66" r="45" fill="#ffc254" />
      <path
        d="M66 40h32m-23 7h12m84 4h38m-10 6h18"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".78"
      />
      <path
        d="M0 109h16V96h17V85h7V69h5v-5h6v5h6v26h8V79h16V60h9v-7h5v7h6v27h19v-6h21V70h19v18h10V59h5V48h4V37h2v11h4v11h5v37h9V72h17v-8h6v64H0Z"
        fill="#82b6c8"
      />
      <path
        d="M19 114h8v-8h20V90h13v7h12V82h8v20h10v-9h21v10h50V90h10v11h13V80h9v-9h5v9h10v17h14v31H19Z"
        fill="#458ba7"
      />
      <path d="M114 72c0-13 11-17 17-22 6 5 17 9 17 22Z" fill="#fff5da" />
      <path d="M109 74h44l4 32h-52Z" fill="#fffbea" />
      <path d="M153 74l9 5 3 27h-8Z" fill="#eed6ab" />
      <path d="M122 106V91q0-5 9-10 9 5 9 10v15Z" fill="#26687e" />
      <path d="M99 106h72v5H99Z" fill="#fffbea" />
      <path d="M0 120q54-14 104-8t118-4v20H0Z" fill="#307691" />
      <path d="M65 126q40-12 84-5t73-1" stroke="#94d9de" fill="none" strokeWidth="3" />
    </svg>
  );
}

export function WeatherCard() {
  const { weather, clock, live } = usePreview();
  const age = weather?.modelTime ? Math.floor((clock - Date.parse(weather.modelTime)) / 60000) : null;
  const current = weather && !weather.isStale && age !== null && age >= 0 && age <= 30;
  const loading = live?.data.weather.status === "loading";
  const failure = live?.data.weather.error;
  return (
    <section className="climate panel">
      <div className="horizon">
        <Skyline />
        <h2 className="row">
          <Sun size={18} />
          Karachi weather
        </h2>
        <strong>{weather?.tempC != null ? weather.tempC + "°C" : "—"}</strong>
        {weather?.feelsC != null && <span>Feels like {weather.feelsC}°C</span>}
      </div>
      <div className="conditions">
        {weather && weather.tempC !== null ? (
          <>
            <div className="row between wrap">
              <span>
                Humidity <b>{weather.rhPct === null ? "—" : weather.rhPct + "%"}</b>
              </span>
              <span>
                Heat index{" "}
                <b>{current && weather.heatIndexC !== null ? weather.heatIndexC.toFixed(1) + "°C" : "—"}</b>
              </span>
            </div>
            <small>
              {current ? "In shade · " : "Last known · "}
              {weather.source === "demo" ? "Sample" : "Open-Meteo"}
              {age !== null && age >= 0 ? " · " + age + " min ago" : ""}
            </small>
          </>
        ) : (
          <strong>{loading ? "Loading weather…" : "Weather unavailable"}</strong>
        )}
        {failure && (
          <small role="status">
            {failure.message}{" "}
            <button className="plain" onClick={() => void live.refresh()}>
              Retry
            </button>
          </small>
        )}
        <Link className="row" href="/safety">
          Heat safety <ArrowUpRight size={16} />
        </Link>
      </div>
    </section>
  );
}
