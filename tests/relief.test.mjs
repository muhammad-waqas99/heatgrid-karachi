import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const backend = new URL("../lib/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(backend) && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const now = Date.parse("2026-12-24T08:00:00Z");
const station = { status: "open", water: true, shade: null, cooling: true, checkedAt: new Date(now).toISOString() };
const timeBefore = (minutes) => new Date(now - minutes * 60_000).toISOString();

test("freshness uses the 120 and 240 minute boundaries and rejects missing or future timestamps", async () => {
  const { getStationFreshness } = await import("../lib/engine/freshness.ts");
  for (const [time, expected] of [
    [timeBefore(0), "confirmed"],
    [timeBefore(119.99), "confirmed"],
    [timeBefore(120), "aging"],
    [timeBefore(239.99), "aging"],
    [timeBefore(240), "stale"],
    [timeBefore(-1), "unconfirmed"],
    [null, "unconfirmed"],
    ["invalid", "unconfirmed"],
  ]) assert.equal(getStationFreshness(time, now).state, expected);
});

test("recommendations require a recent snapshot, fresh open stations and resource flags", async () => {
  const { getEligibleResources } = await import("../lib/engine/freshness.ts");
  assert.deepEqual(getEligibleResources(station, timeBefore(2), now), ["water", "shade"]);
  assert.deepEqual(getEligibleResources({ ...station, water: null, cooling: false }, timeBefore(0), now), []);
  assert.deepEqual(getEligibleResources({ ...station, water: false }, timeBefore(0), now), ["shade"]);
  assert.deepEqual(getEligibleResources({ ...station, status: "temporary" }, timeBefore(0), now), []);
  assert.deepEqual(getEligibleResources({ ...station, status: "closed" }, timeBefore(0), now), []);
  assert.deepEqual(getEligibleResources({ ...station, checkedAt: timeBefore(120) }, timeBefore(0), now), []);
  assert.deepEqual(getEligibleResources(station, timeBefore(2.01), now), []);
  assert.deepEqual(getEligibleResources(station, null, now), []);
});

test("shaded heat index follows the NWS calculation and excludes invalid inputs", async () => {
  const { calculateHeatIndex } = await import("../lib/engine/heatIndex.ts");
  const result = calculateHeatIndex(35, 50);
  assert.ok(result);
  assert.ok(Math.abs(result.heatIndexC - 40.6) < 0.1);
  assert.equal(result.band, "danger");
  assert.equal(calculateHeatIndex(22, 50)?.band, "below_threshold");
  assert.equal(calculateHeatIndex(35, 101), null);
  assert.equal(calculateHeatIndex(Infinity, 50), null);
  assert.equal(calculateHeatIndex(null, 50), null);
});

test("weather requests are coalesced and retain the original fetch and model times", async () => {
  const { createWeatherReader } = await import("../lib/server/weather.ts");
  let clock = now;
  let count = 0;
  const getWeather = createWeatherReader(async (url) => {
    count += 1;
    const query = new URL(url);
    assert.equal(query.searchParams.get("latitude"), "24.8607");
    assert.equal(query.searchParams.get("longitude"), "67.0011");
    assert.equal(query.searchParams.get("timeformat"), "unixtime");
    return Response.json({ current: { time: (clock - 5 * 60_000) / 1000, temperature_2m: 35, relative_humidity_2m: 50 } });
  }, () => clock);

  const [first, second] = await Promise.all([getWeather(), getWeather()]);
  assert.equal(count, 1);
  assert.deepEqual(first, second);
  assert.equal(first.data?.ageMinutes, 5);
  assert.equal(first.data?.feelsC, null);
  clock += 9 * 60_000;
  const cached = await getWeather();
  assert.equal(count, 1);
  assert.equal(cached.data?.fetchedAt, new Date(now).toISOString());
  assert.equal(cached.data?.ageMinutes, 14);
  clock += 60_000;
  await getWeather();
  assert.equal(count, 2);
});

test("provider failure serves labelled stale weather or a sanitized error", async () => {
  const { createWeatherReader } = await import("../lib/server/weather.ts");
  let clock = now;
  let up = true;
  let count = 0;
  const getWeather = createWeatherReader(async () => {
    count += 1;
    return up
      ? Response.json({ current: { time: now / 1000, temperature_2m: 35, relative_humidity_2m: 50 } })
      : new Response("Untrusted upstream diagnostic", { status: 429 });
  }, () => clock);

  assert.equal((await getWeather()).data?.band, "danger");
  clock += 10 * 60_000;
  up = false;
  const fallback = await getWeather();
  assert.equal(fallback.data?.isStale, true);
  assert.equal(fallback.data?.band, null);
  assert.equal(fallback.data?.modelTime, new Date(now).toISOString());
  await getWeather();
  assert.equal(count, 2);

  const unavailable = createWeatherReader(async () => new Response("Private upstream payload", { status: 503 }), () => clock);
  const failure = await unavailable();
  assert.equal(failure.error?.status, 503);
  assert.doesNotMatch(failure.error?.message ?? "", /Private upstream payload/);
});

test("missing, expired and future provider model observations hide the heat band", async () => {
  const { createWeatherReader } = await import("../lib/server/weather.ts");
  for (const modelTime of [null, (now - 31 * 60_000) / 1000, (now + 60_000) / 1000]) {
    const getWeather = createWeatherReader(async () => Response.json({
      current: { time: modelTime, temperature_2m: 35, relative_humidity_2m: 50, apparent_temperature: 37 },
    }), () => now);
    const result = await getWeather();
    assert.equal(result.data?.band, null);
    assert.equal(result.data?.heatIndexC, null);
    assert.equal(result.data?.feelsC, 37);
    assert.equal(result.data?.isStale, true);
  }
});

test("nearby discovery ranks eligible stations by distance with a stable ID tie-break", async () => {
  const { getNearbyRelief } = await import("../lib/engine/geo.ts");
  const origin = { lat: 24.86, lng: 67.03 };
  const stations = [
    { ...station, id: "b", ...origin },
    { ...station, id: "a", ...origin },
    { ...station, id: "c", lat: 24.861, lng: 67.03, water: false },
    { ...station, id: "closed", ...origin, status: "closed" },
  ];
  const ranked = getNearbyRelief(stations, origin, timeBefore(0), now);
  assert.deepEqual(ranked.map(({ station }) => station.id), ["a", "b", "c"]);
  assert.ok(Math.abs(ranked[2].distanceM - 111.2) < 0.1);
  assert.deepEqual(ranked[2].eligibleFor, ["shade"]);
  assert.deepEqual(getNearbyRelief(stations, origin, timeBefore(3), now), []);
});

test("cleanup relief takes at most three eligible stations within one kilometre", async () => {
  const { getCleanupRelief } = await import("../lib/engine/cleanupRelief.ts");
  const venue = { lat: 24.86, lng: 67.03 };
  const stations = [
    { ...station, ...venue, id: "closed", status: "closed" },
    { ...station, ...venue, id: "aging", checkedAt: timeBefore(120) },
    { ...station, ...venue, id: "a", water: false },
    { ...station, ...venue, id: "b", lat: 24.861 },
    { ...station, ...venue, id: "c", lat: 24.8689 },
    { ...station, ...venue, id: "d", lat: 24.86895 },
    { ...station, ...venue, id: "outside", lat: 24.8691 },
  ];
  assert.deepEqual(getCleanupRelief(stations, venue, timeBefore(0), now).map((point) => point.station.id), ["a", "b", "c"]);
  assert.deepEqual(getCleanupRelief(stations.filter((point) => point.id !== "a" && point.id !== "b"), venue,
    timeBefore(0), now).map((point) => point.station.id), ["c", "d"]);
  assert.deepEqual(getCleanupRelief(stations, venue, timeBefore(3), now), []);
});

test("trip proximity finds stations near a segment between route vertices", async () => {
  const { getRouteProximity } = await import("../lib/engine/trip.ts");
  const route = [[67.02, 24.86], [67.04, 24.86]];
  const near = getRouteProximity({ lat: 24.861, lng: 67.03 }, route);
  assert.ok(Math.abs(near.offsetM - 111.2) < 0.1);
  assert.ok(near.distanceAlongM > 1_000);
  const pastEnd = getRouteProximity({ lat: 24.86, lng: 67.044 }, route);
  assert.ok(pastEnd.offsetM > 300);
  assert.equal(getRouteProximity({ lat: 24.86, lng: 67.02 }, route.slice(0, 1)), null);
});
