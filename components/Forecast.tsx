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
      {!startsAt && hours.length > 1 && !weather?.isStale && <Trend hours={hours} />}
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

function Trend({ hours }: { hours: { at: string; tempC: number; feelsC: number | null }[] }) {
  const values = hours
    .flatMap((h) => [h.tempC, h.feelsC])
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (!values.length) return null;
  const low = Math.floor(Math.min(...values)) - 1,
    high = Math.ceil(Math.max(...values)) + 1;
  const x = (i: number) => 32 + (i * 328) / (hours.length - 1);
  const y = (v: number) => 126 - ((v - low) * 108) / (high - low);
  return (
    <figure className="trend">
      <figcaption>Karachi · °C · PKT · Open-Meteo</figcaption>
      <svg
        viewBox="0 0 395 160"
        role="img"
        aria-label="Temperature and feels-like forecast. Hourly readings follow."
      >
        {[low, (high + low) / 2, high].map((v) => (
          <g key={v}>
            <text x="0" y={y(v) + 4}>
              {v}
            </text>
            <path d={"M32 " + y(v) + "H366"} stroke="currentColor" opacity=".16" />
          </g>
        ))}
        {(["tempC", "feelsC"] as const).map((key, j) => (
          <g key={key} stroke={j ? "var(--chart-rust)" : "var(--brand)"}>
            {hours.map((h, i) => {
              const v = h[key],
                prev = hours[i - 1],
                before = prev?.[key];
              if (v == null || !Number.isFinite(v)) return null;
              const label = time.format(new Date(h.at)) + " · " + (j ? "Feels like " : "Air ") + v + "°C";
              return (
                <g key={h.at} tabIndex={0} aria-label={label}>
                  <title>{label}</title>
                  {i > 0 &&
                    before != null &&
                    Number.isFinite(before) &&
                    Date.parse(h.at) - Date.parse(prev.at) === 3600000 && (
                      <>
                        {!j && (
                          <path
                            opacity=".1"
                            stroke="none"
                            fill="var(--brand)"
                            d={["M", x(i - 1), 126, "V", y(before), "L", x(i), y(v), "V126Z"].join(" ")}
                          />
                        )}
                        <line
                          x1={x(i - 1)}
                          y1={y(before)}
                          x2={x(i)}
                          y2={y(v)}
                          strokeWidth="2"
                          strokeDasharray={j ? "5 3" : undefined}
                        />
                      </>
                    )}
                  <circle cx={x(i)} cy={y(v)} r="3" fill="var(--hg-surface)" strokeWidth="2" />
                </g>
              );
            })}
          </g>
        ))}
        {[0, hours.length - 1].map((i) => (
          <text x={x(i)} y="150" textAnchor="middle" key={i}>
            {time.format(new Date(hours[i].at))}
          </text>
        ))}
      </svg>
      <small>Solid · air temperature　 Dashed · feels like</small>
    </figure>
  );
}
