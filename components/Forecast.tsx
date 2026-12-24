"use client";

import { usePreview } from "./demo/Preview";

const time = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi",
  hour: "numeric",
  minute: "2-digit",
});
const day = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi",
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function Forecast({ startsAt }: { startsAt?: string }) {
  const { weather, clock } = usePreview();
  const start = startsAt ? Date.parse(startsAt) : clock;
  const hours =
    startsAt && start < clock - 3600000
      ? []
      : (weather?.hourly
          ?.filter(
            ({ at }) =>
              Date.parse(at) >= start - 3_599_999 && (!startsAt || Date.parse(at) < start + 3 * 3600000),
          )
          .slice(0, startsAt ? 3 : 8) ?? []);
  const days = weather?.daily ?? [];
  const extendedHeat = days.some((entry, index) => entry.maxC >= 40 && (days[index + 1]?.maxC ?? 0) >= 40);
  const hot = weather?.band === "danger" || weather?.band === "extreme_danger";

  return (
    <section className="entry stack forecast">
      <h2>{startsAt ? "Cleanup forecast" : "Karachi forecast"}</h2>
      {hot && !weather?.isStale && (
        <p role="status">
          High modeled heat stress. Move strenuous outdoor activity to a cooler time and take shaded breaks.
        </p>
      )}
      {!startsAt && extendedHeat && !weather?.isStale && (
        <p role="status">
          Forecast heat alert. The Karachi model shows daytime highs of at least 40°C on consecutive days.
        </p>
      )}
      {(!hours.length || weather?.isStale) && (
        <p>
          {weather?.isStale
            ? "Last available forecast. Check current conditions before relying on it."
            : "Hourly forecast is unavailable for this time."}
        </p>
      )}
      {hours.length > 0 && (
        <ul>
          {hours.map((hour) => (
            <li key={hour.at}>
              {day.format(new Date(hour.at))}, {time.format(new Date(hour.at))} · {hour.tempC}°C
              {hour.feelsC !== null && ` · Feels like ${hour.feelsC}°C`}
              {hour.rhPct !== null && ` · Humidity ${hour.rhPct}%`}
            </li>
          ))}
        </ul>
      )}
      {!startsAt && days.length > 0 && (
        <>
          <h3>Daily outlook</h3>
          <ul>
            {days.map((entry) => (
              <li key={entry.at}>
                {day.format(new Date(entry.at))} · {entry.minC}°C to {entry.maxC}°C
              </li>
            ))}
          </ul>
        </>
      )}
      {hours.length > 0 && <small>Open-Meteo city forecast · Pakistan time</small>}
    </section>
  );
}
