import type { WeatherSnapshot } from "../types";

type HeatBand = NonNullable<WeatherSnapshot["band"]>;

function getBand(fahrenheit: number): HeatBand {
  if (fahrenheit < 80) return "below_threshold";
  if (fahrenheit < 90) return "caution";
  if (fahrenheit < 103) return "extreme_caution";
  if (fahrenheit < 125) return "danger";
  return "extreme_danger";
}

export function calculateHeatIndex(tempC: number | null, rhPct: number | null) {
  if (tempC === null || rhPct === null || !Number.isFinite(tempC) || !Number.isFinite(rhPct)
    || tempC < -90 || tempC > 60 || rhPct < 0 || rhPct > 100) return null;

  const tempF = tempC * 9 / 5 + 32;
  const preliminary = (tempF + 61 + (tempF - 68) * 1.2 + rhPct * 0.094) / 2;
  let indexF = (tempF + preliminary) / 2;

  if (indexF >= 80) {
    const tempSquared = tempF ** 2;
    const humiditySquared = rhPct ** 2;
    indexF = -42.379 + 2.04901523 * tempF + 10.14333127 * rhPct - 0.22475541 * tempF * rhPct
      - 0.00683783 * tempSquared - 0.05481717 * humiditySquared
      + 0.00122874 * tempSquared * rhPct + 0.00085282 * tempF * humiditySquared
      - 0.00000199 * tempSquared * humiditySquared;

    if (rhPct < 13 && tempF >= 80 && tempF <= 112) {
      indexF -= ((13 - rhPct) / 4) * Math.sqrt((17 - Math.abs(tempF - 95)) / 17);
    } else if (rhPct > 85 && tempF >= 80 && tempF <= 87) {
      indexF += ((rhPct - 85) / 10) * ((87 - tempF) / 5);
    }
  }

  return { heatIndexC: (indexF - 32) * 5 / 9, band: getBand(indexF) };
}

export function withWeatherAge(weather: WeatherSnapshot, nowMs: number, forceStale = false): WeatherSnapshot {
  const age = weather.modelTime === null ? NaN : (nowMs - Date.parse(weather.modelTime)) / 60_000;
  const ageMinutes = Number.isFinite(age) && age >= 0 ? age : null;
  const isStale = forceStale || weather.isStale === true || ageMinutes === null || ageMinutes > 30;

  return {
    ...weather,
    ageMinutes,
    isStale,
    heatIndexC: isStale ? null : weather.heatIndexC,
    band: isStale ? null : weather.band,
  };
}
