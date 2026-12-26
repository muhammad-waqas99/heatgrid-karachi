"use client";
import {
  ArrowDownUp,
  Footprints,
  Car,
  MapPin,
  Droplet,
  Scan,
  Route,
  Clock3,
  Star,
  Navigation,
  Check,
  X,
  Bike,
  Sun,
} from "lucide-react";
import { SearchBox } from "./Controls";
import { SearchableCombobox } from "./CustomSelect";
import { freshMinutes, waterStatus } from "@/lib/engine/stations";
import { Glide, useEntrance } from "./Motion";
import { useLayoutEffect, useMemo, useRef, useState, useEffect } from "react";
import { getTripRoute } from "@/lib/routing";
import type { RouteResponse, LngLat } from "@/lib/types";
import { usePreview } from "./demo/Preview";
import { checkLabel, distance, inKarachi, metres, type Point, type Station } from "./demo/fixtures";
import Link from "next/link";
import { Locate } from "./Shared";
import { MapLoader } from "./MapLoader";
import { developmentSampleRoadTrip, developmentSampleTrip } from "@/lib/fixtures/development";
import { saddarVia } from "@/lib/fixtures/saddarVia";
import { getRouteProximity } from "@/lib/engine/trip";
import { compareDetour, rankDetours } from "@/lib/engine/detours";
import { Tap, Handoff, Tally } from "./OverviewControls";
import { notify } from "./Feedback";

type Field = "Start" | "Destination";
type Detour = {
  id: string;
  point: Point;
  route: RouteResponse;
  extraM: number;
  extraS: number;
  percent: number | null;
  age?: number;
};
type Plan = {
  base?: RouteResponse;
  detours: Detour[];
  otherCosts?: Omit<Detour, "route">[];
  warning?: string;
};
const xy = ([lat, lng]: Point): LngLat => [lng, lat];
const ll = ([lng, lat]: LngLat): Point => [lat, lng];
const duration = (seconds: number) =>
  seconds < 60 ? Math.round(seconds) + " sec" : Math.round(seconds / 60) + " min";
const delta = (n: number, format: (x: number) => string) => (n < 0 ? "−" : "+") + format(Math.abs(n));
const radiusFor = (mode: "walk" | "road") => (mode === "walk" ? 750 : 1500);
const roadDistance = (m: number) => (m < 1000 ? metres(m) : (m / 1000).toFixed(2) + " km");
const eligible = (c: Station) => waterStatus(c) === "Available";
const flow = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");
function same(p: Point, q?: Point) {
  return !!q && distance(p, q) < 1;
}
function viaOffset(c: Station, route: RouteResponse) {
  return (
    getRouteProximity({ lat: c.point[0], lng: c.point[1] }, route.geometry.coordinates)?.offsetM ?? Infinity
  );
}

export function TripPlanner({ routingConfigured }: { routingConfigured: boolean }) {
  const { destination, camps, weather, clock, live } = usePreview();
  const [from, setFrom] = useState<Point>(),
    [endpoint, setTo] = useState(destination?.point),
    [stationId, setStationId] = useState(destination?.id);
  const [target, setTarget] = useState<Field>("Start"),
    [mode, setMode] = useState<"walk" | "road">("walk"),
    [rider, setRider] = useState(false);
  const [search, setSearch] = useState(""),
    [plan, setPlan] = useState<Plan>(),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  const [fit, setFit] = useState(0),
    [chosen, setChosen] = useState(""),
    [compare, setCompare] = useState(false),
    [turn, setTurn] = useState(0);
  const age = weather?.modelTime ? Math.floor((clock - Date.parse(weather.modelTime)) / 60000) : null;
  const currentWeather = weather && !weather.isStale && age !== null && age >= 0 && age <= 30;
  const pending = useRef<AbortController | null>(null);
  const explicit = useRef("");
  const [selecting, setSelecting] = useState("");
  const request = useRef(0),
    results = useRef<HTMLElement>(null),
    map = useRef<HTMLDivElement>(null);
  const dest = camps.find((c) => c.id === stationId),
    invalid = stationId && (!dest || !eligible(dest) || !same(dest.point, endpoint));
  const to = invalid ? undefined : endpoint,
    anchor = from ?? to,
    base = invalid ? undefined : plan?.base;
  const sample = mode === "road" ? developmentSampleRoadTrip : developmentSampleTrip;
  const choices = camps.map((c) => ({ value: c.id, label: c.name, area: c.area }));
  const trips = (base ? (plan?.detours ?? []) : []).flatMap((d) => {
    const camp = camps.find((c) => c.id === d.id);
    return camp && eligible(camp) && same(camp.point, d.point) ? [{ ...d, camp }] : [];
  });
  const costs = new Map([...trips, ...(plan?.otherCosts ?? [])].map((d) => [d.id, d]));
  const latest = useRef(camps);
  useLayoutEffect(() => {
    latest.current = camps;
  }, [camps]);
  const active = trips.find((t) => t.id === chosen);
  const route = active ? plan?.detours.find((d) => d.id === active.id)?.route : base;
  const waypoint = route?.waypoint;
  const original = useMemo(
    () => (compare && chosen && base ? base.geometry.coordinates.map(ll) : undefined),
    [compare, chosen, base],
  );
  const corridor = radiusFor(mode);
  const line = useMemo(() => route?.geometry.coordinates.map(ll), [route]);
  const pins = [from, to].filter((p): p is Point => !!p);
  const all =
    anchor && plan && !invalid
      ? camps
          .map((c) => ({ camp: c, meters: distance(anchor, c.point) }))
          .sort((a, b) => Number(eligible(b.camp)) - Number(eligible(a.camp)) || a.meters - b.meters)
      : [];
  const rows = all.filter(({ camp: c }) =>
    (c.name + " " + c.area).toLowerCase().includes(search.toLowerCase().trim()),
  );
  const available = all.filter((x) => eligible(x.camp));
  // Show the same water markers as the map, but only routed, confirmed stops can be recommended.
  const nearbyChecks = base
    ? all
        .filter(
          ({ camp }) =>
            camp.water &&
            !same(camp.point, from) &&
            !same(camp.point, to) &&
            !trips.some((t) => t.id === camp.id),
        )
        .map(({ camp }) => ({ camp, offset: viaOffset(camp, base) }))
        .filter(({ offset }) => offset <= corridor)
        .sort((a, b) => a.offset - b.offset)
    : [];
  const ready = !!plan && !invalid;
  useEntrance(results, ready ? pins.join() + mode : "empty", ".station-option,.stop-card");
  useEffect(
    () => () => {
      pending.current?.abort();
      request.current++;
    },
    [],
  );
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(timer);
  }, [done]);
  function reset() {
    pending.current?.abort();
    request.current++;
    setSelecting("");
    setPlan(undefined);
    explicit.current = "";
    setBusy(false);
    setSearch("");
    setChosen("");
    setCompare(false);
    setDone(false);
  }
  function pick(p: Point, field: Field = target) {
    if (!inKarachi(p)) return notify("Choose a point in the Karachi demo area.", "warning");
    const station = camps.find((c) => same(c.point, p));
    if (field === "Destination" && station && !eligible(station))
      return notify(station.name + " · " + waterStatus(station) + ". Choose another destination.", "warning");
    if (same(p, field === "Start" ? to : from)) return notify("Choose two different points.", "warning");
    const recalculate = !!(base || busy);
    if (recalculate && (field === "Start" ? to : from))
      void find(field === "Start" ? p : from, field === "Destination" ? p : to, mode, explicit.current);
    else reset();
    if (field === "Start") {
      setFrom(p);
      setTarget("Destination");
    } else {
      setTo(p);
      setStationId(station?.id);
      setTarget(from ? "Destination" : "Start");
    }
  }
  function swap() {
    const next = camps.find((c) => same(c.point, from));
    if (next && !eligible(next)) return notify(next.name + " · " + waterStatus(next), "warning");
    if ((base || busy) && from && to) void find(to, from, mode, explicit.current);
    else reset();
    setFrom(to);
    setTo(from);
    setStationId(next?.id);
    setTarget(to ? "Destination" : "Start");
    setTurn((t) => t + 1);
  }
  function finish(data: Plan, token: number, preferred = "") {
    if (request.current !== token) return;
    const valid = data.detours.filter((d) =>
      latest.current.some((c) => c.id === d.id && eligible(c) && same(d.point, c.point)),
    );
    const pick = valid.find((d) => d.id === preferred) ?? valid[0];
    setChosen(pick?.id ?? "");
    if (preferred && preferred !== pick?.id) {
      explicit.current = "";
      notify("Your previous stop could not be routed. Check the new journey.", "warning");
    }
    setPlan({ ...data, detours: valid });
    setBusy(false);
    setDone(!data.warning && latest.current.some(eligible));
    const n = latest.current.filter(eligible).length;
    if (data.warning) notify(data.warning, "warning");
    else if (data.base && !valid.length && n)
      notify("Direct route only. No verified water stop nearby.", "info");
    else if (!n)
      notify(
        data.base ? "Route ready. No recent water confirmations." : "No recent water confirmations.",
        "info",
      );
    else
      notify(
        n +
          (n === 1 ? " available water station" : " available water stations") +
          (data.base ? " · " + valid.length + (valid.length === 1 ? " routed stop" : " routed stops") : ""),
        "success",
      );
    requestAnimationFrame(() => {
      if (token !== request.current) return;
      const el = results.current;
      if (!data.base && el && el.getBoundingClientRect().top > innerHeight * 0.66)
        window.scrollBy({ top: el.getBoundingClientRect().top - innerHeight * 0.43, behavior: flow() });
    });
  }
  function loadSample(mode: "walk" | "road") {
    const sample = mode === "road" ? developmentSampleRoadTrip : developmentSampleTrip;
    reset();
    setFrom(ll(sample.request.from));
    setTo(ll(sample.request.to));
    setStationId(undefined);
    setTarget("Start");
    const station = camps.find(
      (c) => same(c.point, [24.862, 67.029]) && eligible(c) && (!live || c.record?.isDemo),
    );
    const via: RouteResponse = { ...sample.route, ...saddarVia[mode] };
    finish(
      {
        base: sample.route,
        detours: station
          ? [{ id: station.id, point: station.point, route: via, ...compareDetour(sample.route, via) }]
          : [],
      },
      request.current,
    );
  }
  function changeMode(next: "walk" | "road") {
    if (mode === next) return;
    setMode(next);
    if (base?.source === "demo") loadSample(next);
    else if ((base || busy) && from && to) void find(from, to, next, explicit.current);
    else reset();
  }
  async function find(from: Point | undefined, to: Point | undefined, mode: "walk" | "road", preferred = "") {
    if (!from && !to) return;
    if (
      !routingConfigured &&
      from?.join() === ll(sample.request.from).join() &&
      to?.join() === ll(sample.request.to).join()
    )
      return loadSample(mode);
    reset();
    explicit.current = preferred;
    const controller = new AbortController();
    pending.current = controller;
    const token = request.current;
    if (!from || !to) return finish({ detours: [] }, token);
    if (!routingConfigured)
      return finish(
        { detours: [], warning: "Live routing unavailable. Showing straight-line distances from A only." },
        token,
      );
    setBusy(true);
    const input = { from: xy(from), to: xy(to), mode };
    const direct = await getTripRoute(input, controller.signal);
    if (token !== request.current) return;
    if (!direct.ok)
      return finish({ detours: [], warning: direct.error.message + " Straight-line distances only." }, token);
    const base = direct.data,
      detours: Detour[] = [];
    const radius = radiusFor(mode);
    const seen = new Set<string>();
    const locations = latest.current
      .filter((c) => eligible(c) && !same(c.point, from) && !same(c.point, to))
      .map((c) => ({ c, offset: viaOffset(c, base) }))
      .sort((a, b) => Number(b.c.id === preferred) - Number(a.c.id === preferred) || a.offset - b.offset)
      .filter(({ c }) => {
        const key = c.point.join();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    const candidates = locations.filter(({ c, offset }) => offset <= radius || c.id === preferred);
    const outside = locations.filter(({ c, offset }) => offset > radius && c.id !== preferred);
    let incomplete = false;
    async function worker() {
      while (token === request.current && candidates.length) {
        const { c } = candidates.shift()!;
        const result = await getTripRoute({ ...input, via: xy(c.point) }, controller.signal);
        if (!result.ok || !result.data.waypoint) {
          incomplete = true;
          if (!result.ok && result.error.status === 429) {
            candidates.length = 0;
            outside.length = 0;
          }
          continue;
        }
        detours.push({
          age: c.age ?? undefined,
          id: c.id,
          point: c.point,
          route: result.data,
          ...compareDetour(base, result.data),
        });
      }
    }
    await Promise.all([worker(), worker()]);
    finish(
      {
        base,
        detours: rankDetours(detours),
        warning: incomplete
          ? "Some detours could not be verified. Only confirmed routes are shown."
          : undefined,
      },
      token,
      preferred,
    );
    // Publish the recommended trip first. Price farther list entries sequentially,
    // without letting an off-corridor stop become the automatic suggestion.
    for (const { c } of outside) {
      if (token !== request.current || controller.signal.aborted) break;
      if (!latest.current.some((st) => st.id === c.id && eligible(st) && same(st.point, c.point))) continue;
      const result = await getTripRoute({ ...input, via: xy(c.point) }, controller.signal);
      if (token !== request.current) break;
      if (!result.ok) {
        if (result.error.status === 429 || result.error.status === 503) break;
        continue;
      }
      const cost = { id: c.id, point: c.point, ...compareDetour(base, result.data) };
      setPlan((prev) =>
        prev?.base === base ? { ...prev, otherCosts: [...(prev.otherCosts ?? []), cost] } : prev,
      );
    }
  }
  async function showRoute(id: string) {
    if (!from || !to) return notify("Choose a start and destination first.", "info");
    if (!base) return notify("Routing unavailable. Load the sample trip to try a water stop.", "warning");
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const token = ++request.current;
    setSelecting("");
    if (id) {
      const camp = camps.find((c) => c.id === id);
      if (!camp || !eligible(camp) || same(camp.point, from) || same(camp.point, to) || chosen === id)
        return notify("Choose a different available water station.", "warning");
      setSelecting(id);
      let via: RouteResponse | undefined;
      if (base.source === "demo") {
        // Only use OSRM recordings for the fixed sample pins and matching demo station coordinates.
        via = trips.find((t) => t.id === id)?.route;
        if (!via && (!live || camp.record?.isDemo)) {
          try {
            const cache = (await import("@/lib/fixtures/saddarStops.json")).default[mode];
            const entry = cache[xy(camp.point).join() as keyof typeof cache];
            if (entry)
              via = {
                ...base,
                ...entry,
                geometry: {
                  type: "LineString",
                  coordinates: entry.geometry.coordinates.map(([x, y]): LngLat => [x, y]),
                },
              };
          } catch {
            /* unavailable offline */
          }
        }
      } else {
        const result = await getTripRoute(
          { from: xy(from), to: xy(to), mode, via: xy(camp.point) },
          controller.signal,
        );
        if (result.ok) via = result.data;
      }
      if (token !== request.current) return;
      setSelecting("");
      const fresh = latest.current.find((c) => c.id === id);
      if (
        !fresh ||
        !eligible(fresh) ||
        !same(camp.point, fresh.point) ||
        !via ||
        (via.source === "demo" ? viaOffset(camp, via) > 100 : !via.waypoint)
      ) {
        notify("No verified route to this stop. Your previous route is unchanged.", "warning");
        return;
      }
      const revised = { id, point: camp.point, route: via, ...compareDetour(base, via) };
      setPlan((prev) =>
        prev
          ? {
              ...prev,
              otherCosts: prev.otherCosts?.filter((d) => d.id !== id),
              detours: rankDetours([
                ...prev.detours.filter((d) => d.id !== id),
                { ...revised, age: fresh.age ?? undefined },
              ]),
            }
          : prev,
      );
    }
    explicit.current = id;
    setChosen(id);
    setCompare(false);
    setFit((v) => v + 1);
    notify(
      id
        ? "Water stop added. Destination kept."
        : chosen
          ? "Water stop removed."
          : "Showing the direct route.",
      "success",
    );
    map.current?.scrollIntoView({ behavior: flow(), block: "center" });
  }
  function actions(c: Station) {
    const selected = active?.id === c.id && chosen === c.id;
    return (
      <div className="water-actions">
        <button
          className="plain"
          disabled={same(c.point, from) || same(c.point, to)}
          aria-label={"Use as destination — " + c.name}
          onClick={() => {
            pick(c.point, "Destination");
            map.current?.scrollIntoView({ block: "center", behavior: flow() });
          }}
        >
          Set as B
        </button>
        <Tap
          className="outline"
          busy={selecting === c.id}
          disabled={!!selecting || !base || !from || !to || same(c.point, from) || same(c.point, to)}
          aria-label={(selected ? "Remove from route — " : "Add to route — ") + c.name}
          onClick={() => showRoute(selected ? "" : c.id)}
        >
          {selected ? "Remove stop" : "Add to Route"}
        </Tap>
      </div>
    );
  }
  const nearest = available.filter((x) => !same(x.camp.point, anchor) && !same(x.camp.point, to)).slice(0, 3);
  return (
    <div className="journey">
      <div className="journey-title row between wrap">
        <h1>Trip planner</h1>
        <button className="plain row" onClick={() => loadSample(mode)}>
          <Route size={16} />
          Load sample trip
        </button>
      </div>
      <Link href="/safety" className="weather-strip">
        <Sun size={20} />
        <strong>Karachi {weather?.tempC != null ? weather.tempC + "°C" : "· Weather unavailable"}</strong>
        {weather?.feelsC != null && <span>Feels like {weather.feelsC}°C</span>}
        {weather && (
          <small>
            {weather.source === "demo" ? "Sample" : "Open-Meteo"} ·{" "}
            {currentWeather ? age + " min ago" : "Out of date"}
          </small>
        )}
        {currentWeather && weather.band && <b>{weather.band.replaceAll("_", " ")}</b>}
        <small>
          {currentWeather && ["danger", "extreme_danger"].includes(weather.band ?? "")
            ? "Consider rescheduling strenuous activity. "
            : ""}
          Carry water and take breaks in shade.
        </small>
      </Link>
      <div className="journey-top">
        <section className="panel directions">
          <div className="row between">
            <h2>Plan your route</h2>
            <button
              type="button"
              className="plain"
              onClick={() => {
                reset();
                setFrom(undefined);
                setTo(undefined);
                setStationId(undefined);
                setTarget("Start");
              }}
            >
              Clear
            </button>
          </div>
          <Glide selected={mode}>
            {(["walk", "road"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => {
                  if (mode === m) return;
                  changeMode(m);
                  setRider(false);
                }}
              >
                {m === "walk" ? <Footprints size={17} /> : <Car size={17} />}
                {m === "walk" ? "Walk" : "Road"}
              </button>
            ))}
          </Glide>
          <div className="endpoints">
            {(["Start", "Destination"] as const).map((field, i) => {
              const p = i ? to : from,
                c = camps.find((x) => same(x.point, p));
              return (
                <div key={field} className="point-choice" data-current={target === field}>
                  <button
                    className="point-letter"
                    aria-label={field + " map pin"}
                    aria-pressed={target === field}
                    onClick={() => setTarget(field)}
                  >
                    {i ? "B" : "A"}
                  </button>
                  <SearchableCombobox
                    label={field + " landmark"}
                    value={c?.id ?? ""}
                    options={choices}
                    onOpen={() => setTarget(field)}
                    choose={(id) => {
                      const match = camps.find((x) => x.id === id);
                      if (match) pick(match.point, field);
                    }}
                  >
                    <small>{field}</small>
                    <strong>
                      {c?.name ??
                        (p ? p.map((v) => v.toFixed(5)).join(", ") : i ? "Where to?" : "Choose a start")}
                    </strong>
                  </SearchableCombobox>
                </div>
              );
            })}
            <button
              aria-label="Swap locations"
              title="Swap locations"
              className="swap-pins"
              disabled={!from && !to}
              onClick={swap}
            >
              <ArrowDownUp size={17} key={turn} />
            </button>
          </div>
          <div className="pin-tools">
            <Locate onPoint={(p) => pick(p, "Start")} />
            <button
              className="plain row"
              onClick={() => {
                setTarget(target === "Start" ? "Destination" : "Start");
              }}
            >
              <MapPin size={15} />
              Pin {target === "Start" ? "B" : "A"} instead
            </button>
          </div>
          <small>Tap the map to place {target === "Start" ? "A" : "B"}. Drag a pin to adjust it.</small>
          <label className="ride">
            <Bike size={18} /> Rider mode
            <input
              type="checkbox"
              checked={rider}
              onChange={(e) => {
                if (e.target.checked && mode !== "road") {
                  changeMode("road");
                }
                setRider(e.target.checked);
              }}
            />
          </label>
          {rider && <small>Car-based estimate. Stop before using your phone.</small>}
          {invalid && <small role="alert">Destination unavailable. Choose a new point.</small>}
          <Tap
            className="find-water"
            disabled={!anchor || !!invalid || !!selecting}
            busy={busy}
            done={done}
            onClick={() => find(from, to, mode)}
            aria-label="Find nearby water"
          >
            {!busy && !done && <Droplet size={18} />}
            {busy ? "Comparing routes…" : done ? "Search complete" : "Find nearby water"}
          </Tap>
          {!route && (
            <small>
              {routingConfigured
                ? "Route searches send pins and eligible station coordinates to OpenRouteService."
                : "Live routing unavailable. Try the fixed Saddar sample or compare straight-line distances."}
            </small>
          )}
          {route && (
            <div className="trip-summary" role="status">
              <strong>
                <Route size={16} />
                {roadDistance(route.distanceM)}
              </strong>
              <strong>
                <Clock3 size={16} />
                {duration(route.durationS)}
              </strong>
              <small>
                {base?.source === "demo" ? "Sample · " : ""}
                {active ? "A → " + active.camp.name + " → B · Available" : "Direct route"}
              </small>
              {active && base && (
                <>
                  {waypoint && (
                    <small>
                      To water {roadDistance(waypoint.legs[0].distanceM)} · Remaining{" "}
                      {roadDistance(waypoint.legs[1].distanceM)}
                    </small>
                  )}
                  <small>
                    Detour {delta(active.extraM, metres)} · {delta(active.extraS, duration)}{" "}
                    {active.percent !== null && "(" + delta(active.percent, (n) => n.toFixed(1) + "%") + ")"}
                  </small>
                  <button className="plain" aria-pressed={compare} onClick={() => setCompare(!compare)}>
                    {compare ? "Hide direct route" : "Compare direct route"}
                  </button>
                  {compare && (
                    <small>
                      Direct A → B · {roadDistance(base.distanceM)} · {duration(base.durationS)} · dashed line
                    </small>
                  )}
                </>
              )}
            </div>
          )}
          {active && (
            <div className="row between wrap">
              <button
                className="plain"
                onClick={() => {
                  setSearch("");
                  results.current?.scrollIntoView({ behavior: flow(), block: "start" });
                  results.current?.querySelector("input")?.focus({ preventScroll: true });
                }}
              >
                Change station
              </button>
              <button className="plain row" onClick={() => showRoute("")}>
                <X size={16} />
                Remove water stop
              </button>
            </div>
          )}
        </section>
        <div ref={map} className="trip-map" data-stop={active?.id}>
          <MapLoader
            journey
            citywide
            recenter={fit}
            stop={active?.point}
            split={waypoint?.index}
            comparison={active ? original : undefined}
            legLabels={
              waypoint
                ? waypoint.legs.map(
                    (leg, i) =>
                      (i ? "Water → B" : "A → Water") +
                      " · " +
                      metres(leg.distanceM) +
                      " · " +
                      duration(leg.durationS),
                  )
                : route
                  ? [metres(route.distanceM) + " · " + duration(route.durationS)]
                  : undefined
            }
            onSelect={(id) => {
              const c = camps.find((c) => c.id === id);
              if (c && base && eligible(c)) {
                if (c.id !== chosen) void showRoute(c.id);
              } else if (c && !base) pick(c.point);
              else if (c) notify(c.name + " · " + waterStatus(c), "warning");
            }}
            items={camps
              .filter((c) => c.water && c.id !== active?.id && !pins.some((p) => same(p, c.point)))
              .map((c) => ({
                ...c,
                layer: "Water",
                inactive: !eligible(c),
                detail: waterStatus(c) + " · " + checkLabel(c),
              }))}
            route={line}
            pins={pins}
            pinLabels={from ? ["A", "B"] : ["B"]}
            focus={to ?? from}
            onPin={pick}
            onPinMove={(i, p) => pick(p, i === 0 && from ? "Start" : "Destination")}
          />
          <div className="trip-caption">
            <Navigation size={15} />
            {base?.source === "demo"
              ? "Saddar sample"
              : active
                ? chosen
                  ? "Via water stop"
                  : "Route preview"
                : route
                  ? "Direct route"
                  : "Karachi"}
          </div>
          {line && (
            <button className="fit-trip" aria-label="Fit route" onClick={() => setFit((n) => n + 1)}>
              <Scan size={20} />
            </button>
          )}
          {route && line && (
            <div className="trip-credit">
              {route.attribution}
              <br />
              {pins
                .map((p, i) => {
                  const gap = distance(p, line[i ? line.length - 1 : 0]);
                  return (i ? "B" : "A") + (gap < 2 ? " on route" : " snapped " + metres(gap));
                })
                .join(" · ")}
              {active &&
                " · Stop " + metres(waypoint?.offsetM ?? viaOffset(active.camp, route)) + " from road"}
            </div>
          )}
        </div>
      </div>
      <section
        className="trip-results"
        data-ready={ready || busy}
        ref={results}
        aria-label="Nearby water stations"
      >
        <div className="panel water-list">
          <div className="row between wrap">
            <h2>Water stations {ready && <Tally value={rows.length} />}</h2>
            {ready && (
              <SearchBox label="Filter stations by name or area" value={search} onChange={setSearch} />
            )}
          </div>
          <Handoff kind="stations" loading={busy}>
            {!ready ? (
              <div className="journey-empty">
                <MapPin />
                Select a start or destination and press Find nearby water.
              </div>
            ) : (
              <>
                <small>
                  Straight-line from {from ? "your start" : "your destination"} · {available.length} confirmed
                  available citywide
                </small>
                {!rows.length && <p role="status">No matching stations.</p>}
                <div className="trip-scroll">
                  {rows.map(({ camp: c, meters }) => {
                    const t = costs.get(c.id);
                    return (
                      <div key={c.id} className="station-option" data-active={active?.id === c.id}>
                        <span className="water-dot">
                          <Droplet size={17} />
                        </span>
                        <div>
                          <strong>{c.name}</strong>
                          <small>
                            {c.area} · {metres(meters)}
                            {same(c.point, from) && " · Current start"}
                          </small>
                          <small>
                            {checkLabel(c)}
                            {c.record?.isDemo && " · Demo"}
                          </small>
                        </div>
                        <span className="water-state" data-ok={eligible(c)}>
                          {waterStatus(c)}
                        </span>
                        {eligible(c) && actions(c)}
                        {!t &&
                          base?.source === "openrouteservice" &&
                          eligible(c) &&
                          !same(c.point, from) &&
                          !same(c.point, to) && <small className="trip-cost">No verified detour yet</small>}
                        {t && eligible(c) && same(c.point, t.point) && (
                          <small className="trip-cost" key={t.id}>
                            Detour {delta(t.extraM, metres)} · {delta(t.extraS, duration)}
                            <span className="proximity">
                              <i style={{ width: 100 / (1 + Math.max(0, t.extraM) / 500) + "%" }} />
                            </span>
                          </small>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Handoff>
        </div>
        <aside className="panel suggestions">
          <h2>
            <Star size={18} />{" "}
            {ready && !base
              ? "Nearest by straight line"
              : base && !trips.length
                ? "Water along your route"
                : "Recommended stops"}
          </h2>
          <Handoff kind="charts" loading={busy}>
            {!ready ? (
              <div className="journey-empty">
                <Route />
                Set both points to compare water stops along the route.
              </div>
            ) : !base ? (
              <>
                <small>{plan?.warning ?? "Set both points and search to compare detours."}</small>
                <div className="trip-scroll">
                  {nearest.map(({ camp: c, meters }) => (
                    <article className="near-stop" key={c.id}>
                      <div className="row between">
                        <strong>{c.name}</strong>
                        <b>{metres(meters)}</b>
                      </div>
                      <div className="proximity" aria-hidden>
                        <i style={{ width: 100 / (1 + meters / 1000) + "%" }} />
                      </div>
                      <small>
                        {c.area} · {checkLabel(c)} · Available
                      </small>
                      <button
                        className="plain"
                        onClick={() => pick(c.point, "Destination")}
                        aria-label={"Set " + c.name + " as B"}
                      >
                        Set as B
                      </button>
                    </article>
                  ))}
                </div>
                {!nearest.length && <p>No other confirmed water available.</p>}
              </>
            ) : (
              <>
                <small>
                  {base.source === "demo" ? "Fixed sample · " : ""}
                  {trips.length
                    ? "Verified routes ranked by extra distance, then time."
                    : "No verified water stops within " + metres(corridor) + "."}
                </small>
                {plan?.warning && <small>{plan.warning}</small>}
                {base.source !== "demo" && (
                  <small>
                    OpenRouteService · {base.profile === "driving-car" ? "Car" : "Walking"} profile
                  </small>
                )}
                {chosen && !active && <p role="alert">Stop no longer available. Showing direct route.</p>}
                {!trips.length && !nearbyChecks.length && (
                  <p>No other mapped water points within this corridor.</p>
                )}
                <div className="trip-scroll">
                  {trips.map((d, i) => (
                    <article className="stop-card" key={d.id} data-picked={chosen === d.id}>
                      {i === 0 && (
                        <span className="best">
                          <Star size={13} />
                          Best Route · Minimum Detour
                        </span>
                      )}
                      {i > 0 && d.extraS === Math.min(...trips.map((t) => t.extraS)) && (
                        <span className="best">Fastest Option</span>
                      )}
                      <div className="row between wrap">
                        <h3>{d.camp.name}</h3>
                        <span className="water-state" data-ok="true">
                          Available
                        </span>
                      </div>
                      <small>
                        {d.camp.area} · {checkLabel(d.camp)}
                      </small>
                      <small>
                        {d.route.waypoint
                          ? roadDistance(d.route.waypoint.legs[0].distanceM) +
                            " to water · " +
                            roadDistance(d.route.waypoint.legs[1].distanceM) +
                            " remaining"
                          : metres(distance(from!, d.point)) + " from start · straight-line"}
                      </small>
                      <div className="proximity" title="Proximity to the direct route">
                        <i
                          style={{
                            width: Math.max(0, 100 - (100 * viaOffset(d.camp, base)) / corridor) + "%",
                          }}
                        />
                      </div>
                      <small>{metres(viaOffset(d.camp, base))} from direct route · straight-line</small>
                      <div className="row">
                        Detour <Route size={16} />
                        {delta(d.extraM, metres)}
                        <Clock3 size={16} />
                        {delta(d.extraS, duration)}
                      </div>
                      <Tap
                        busy={selecting === d.id}
                        disabled={!!selecting}
                        className="outline"
                        onClick={() => showRoute(chosen === d.id ? "" : d.id)}
                      >
                        {chosen === d.id ? (
                          <>
                            <Check size={16} />
                            Remove stop
                          </>
                        ) : (
                          "Select This Station"
                        )}
                      </Tap>
                    </article>
                  ))}
                  {nearbyChecks.length > 0 && (
                    <section className="route-checks">
                      <h3>Other water points · {nearbyChecks.length}</h3>
                      <small>
                        Not recommended. Stops need a verified detour and an open station with water checked
                        in the last {freshMinutes} minutes.
                      </small>
                      {nearbyChecks.map(({ camp, offset }) => (
                        <article key={camp.id} className="near-stop">
                          <div className="row between wrap">
                            <strong>{camp.name}</strong>
                            <b>{metres(offset)} off route</b>
                          </div>
                          <small>
                            {camp.area} · {checkLabel(camp)}
                            {camp.record?.isDemo && " · Demo"}
                          </small>
                          <span className="water-state">
                            {eligible(camp) ? "Detour unverified" : waterStatus(camp)}
                          </span>
                          {eligible(camp) && actions(camp)}
                        </article>
                      ))}
                    </section>
                  )}
                </div>
              </>
            )}
          </Handoff>
        </aside>
      </section>
    </div>
  );
}
