import { calculateHeatIndex, withWeatherAge } from "../engine/heatIndex";
import type { ContractError, Result } from "../errors";
import type { WeatherSnapshot } from "../types";

const requestUrl = new URL("https://api.open-meteo.com/v1/forecast");
requestUrl.search = new URLSearchParams({
  latitude: "24.8607",
  longitude: "67.0011",
  current: "temperature_2m,relative_humidity_2m,apparent_temperature",
  hourly: "temperature_2m,relative_humidity_2m,apparent_temperature",
  daily: "temperature_2m_min,temperature_2m_max",
  forecast_days: "4",
  timezone: "Asia/Karachi",
  timeformat: "unixtime",
}).toString();

const refreshMs = 600_000;
const retryDelayMs = 30_000;
const unavailable = {
  code: "provider_unavailable",
  status: 503,
  message: "Current Karachi weather is temporarily unavailable.",
} satisfies ContractError;
const quotaExceeded = {
  code: "rate_limited",
  status: 429,
  message: "Weather requests are temporarily limited. Try again shortly.",
} satisfies ContractError;

function parseMeasurement(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function readSeries(value: unknown): Record<string, unknown[]> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1])));
}

function parseHourly(value: unknown): NonNullable<WeatherSnapshot["hourly"]> {
  const series = readSeries(value);
  return (series.time ?? []).slice(0, 96).flatMap((time, index) => {
    const seconds = parseMeasurement(time, 0, 8.64e12);
    const tempC = parseMeasurement(series.temperature_2m?.[index], -90, 60);
    if (seconds === null || tempC === null) return [];
    return [{
      at: new Date(seconds * 1000).toISOString(), tempC,
      rhPct: parseMeasurement(series.relative_humidity_2m?.[index], 0, 100),
      feelsC: parseMeasurement(series.apparent_temperature?.[index], -120, 120),
    }];
  });
}

function parseDaily(value: unknown): NonNullable<WeatherSnapshot["daily"]> {
  const series = readSeries(value);
  return (series.time ?? []).slice(0, 4).flatMap((time, index) => {
    const seconds = parseMeasurement(time, 0, 8.64e12);
    const minC = parseMeasurement(series.temperature_2m_min?.[index], -90, 60);
    const maxC = parseMeasurement(series.temperature_2m_max?.[index], -90, 60);
    if (seconds === null || minC === null || maxC === null || minC > maxC) return [];
    return [{ at: new Date(seconds * 1000).toISOString(), minC, maxC }];
  });
}

function parseObservation(payload: unknown, fetchedAt: number): WeatherSnapshot | null {
  if (!payload || typeof payload !== "object" || !("current" in payload)
    || !payload.current || typeof payload.current !== "object") return null;

  const current: Record<string, unknown> = { ...payload.current };
  const seconds = parseMeasurement(current.time, 0, 8.64e12);
  const tempC = parseMeasurement(current.temperature_2m, -90, 60);
  const rhPct = parseMeasurement(current.relative_humidity_2m, 0, 100);
  const feelsC = parseMeasurement(current.apparent_temperature, -120, 120);
  const heat = calculateHeatIndex(tempC, rhPct);
  if (tempC === null && rhPct === null && feelsC === null) return null;

  return {
    tempC,
    feelsC,
    rhPct,
    modelTime: seconds === null ? null : new Date(seconds * 1000).toISOString(),
    fetchedAt: new Date(fetchedAt).toISOString(),
    ageMinutes: null,
    heatIndexC: heat?.heatIndexC ?? null,
    band: heat?.band ?? null,
    source: "open-meteo",
    hourly: parseHourly("hourly" in payload ? payload.hourly : null),
    daily: parseDaily("daily" in payload ? payload.daily : null),
  };
}

export function createWeatherReader(fetchWeather: typeof fetch = fetch, now = Date.now) {
  let cache: { observation: WeatherSnapshot; fetchedAt: number } | null = null;
  let failedRequest: { error: ContractError; retryAt: number } | null = null;
  let pending: Promise<Result<WeatherSnapshot>> | null = null;

  function failure(error: ContractError): Result<WeatherSnapshot> {
    const timestamp = now();
    failedRequest = { error, retryAt: timestamp + retryDelayMs };
    return cache ? { ok: true, data: withWeatherAge(cache.observation, timestamp, true) } : { ok: false, error };
  }

  async function fetchObservation(): Promise<Result<WeatherSnapshot>> {
    try {
      const response = await fetchWeather(requestUrl, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) return failure(response.status === 429 ? quotaExceeded : unavailable);

      const payload: unknown = await response.json();
      const fetchedAt = now();
      const observation = parseObservation(payload, fetchedAt);
      if (!observation) return failure(unavailable);

      cache = { observation, fetchedAt };
      failedRequest = null;
      return { ok: true, data: withWeatherAge(observation, fetchedAt) };
    } catch {
      return failure(unavailable);
    }
  }

  return async function getWeather(): Promise<Result<WeatherSnapshot>> {
    const timestamp = now();
    if (pending) return pending;
    if (cache && timestamp - cache.fetchedAt < refreshMs) {
      return { ok: true, data: withWeatherAge(cache.observation, timestamp) };
    }
    if (failedRequest && timestamp < failedRequest.retryAt) {
      return cache
        ? { ok: true, data: withWeatherAge(cache.observation, timestamp, true) }
        : { ok: false, error: failedRequest.error };
    }

    pending = fetchObservation().finally(() => { pending = null; });
    return pending;
  };
}

export const getKarachiWeather = createWeatherReader();
