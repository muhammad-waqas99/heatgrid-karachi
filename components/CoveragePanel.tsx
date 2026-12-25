"use client";
import { AnimatedDisclosure } from "./Disclosure";

import { useEffect, useState } from "react";
import { stationTotals } from "@/lib/engine/stations";
import { getCoverage } from "@/lib/engine/coverage";
import { hasRecentReliefSync } from "@/lib/engine/freshness";
import type { PlanningZone } from "@/lib/database.types";
import { createDevelopmentFixtures } from "@/lib/fixtures/development";
import { getPlanningZones } from "@/lib/planning";
import { usePreview } from "./demo/Preview";
import { metres } from "./demo/fixtures";
import { DataNotice } from "./DataNotice";
import { ZoneDepth } from "./ZoneDepth";
import { MapLoader } from "./MapLoader";

export function CoveragePanel() {
  const { live, clock, camps } = usePreview();
  const [area, setArea] = useState("");
  const [query, setQuery] = useState("");
  const [demo] = useState(() => (!live ? createDevelopmentFixtures(new Date(clock)) : null));
  const [zones, setZones] = useState<readonly PlanningZone[]>(demo?.planningZones ?? []);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(demo ? "ready" : "loading");
  const [attempt, setAttempt] = useState(0);
  const userId = live?.auth.session.status === "authenticated" ? live.auth.session.profile.userId : null;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void getPlanningZones().then((result) => {
      if (!active) return;
      if (result.ok) setZones(result.data);
      setStatus(result.ok ? "ready" : "error");
    });
    return () => {
      active = false;
    };
  }, [attempt, userId]);

  if (status === "loading") return <DataNotice loading>Loading planning zones…</DataNotice>;
  if (status === "error")
    return (
      <DataNotice
        error
        retry={() => {
          setStatus("loading");
          setAttempt((value) => value + 1);
        }}
      >
        Planning zones could not be loaded.
      </DataNotice>
    );

  const snapshot = live?.data.relief.data ?? demo?.relief;
  const syncedAt = live ? live.data.sync.lastSyncedAt : (demo?.relief.asOf ?? null);
  if (
    live &&
    (!snapshot || !hasRecentReliefSync(syncedAt, clock) || live.data.sync.connection === "offline")
  ) {
    return (
      <DataNotice retry={() => void live.refresh()}>
        Refresh station data before calculating the coverage grid.
      </DataNotice>
    );
  }

  const groups = [...new Set(camps.map((c) => c.area))]
    .sort()
    .map((name) => ({ name, ...stationTotals(camps.filter((c) => c.area === name)) }));
  const filtered = groups.filter((g) => g.name.toLowerCase().includes(query.toLowerCase()));
  const stations = filtered.filter((g) => !area || area === g.name).flatMap((g) => g.camps);
  const { cells, candidates } = getCoverage(
    zones,
    snapshot?.stations ?? [],
    demo ? new Date(clock).toISOString() : syncedAt,
    clock,
  );
  return (
    <section className="stack">
      <h2>Water coverage</h2>
      <p>Simulated 500 m cells. Distances are straight-line estimates to confirmed water stations.</p>
      <div className="coverage-grid">
        <div className="area-list stack">
          <h3>Confirmed by area</h3>
          <small>
            Water and shade · fresh checks / stations · {live ? "Station records" : "Sample"} ·{" "}
            {new Date(clock).toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi" })} PKT
          </small>
          <label className="field">
            Area
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setArea("");
              }}
            />
          </label>
          <button
            className="plain"
            onClick={() => {
              setArea("");
              setQuery("");
            }}
          >
            All areas
          </button>
          {!filtered.length && <p>No matching areas</p>}
          {filtered.map((g) => (
            <button
              className="area-row"
              key={g.name}
              aria-pressed={g.name === area}
              onClick={() => setArea(g.name === area ? "" : g.name)}
            >
              <strong>{g.name}</strong>
              <span>
                Water {g.water}/{g.camps.length}
              </span>
              <meter min={0} max={g.camps.length} value={g.water} aria-label="Water" />
              <span>
                Shade {g.shade}/{g.camps.length}
              </span>
              <meter min={0} max={g.camps.length} value={g.shade} aria-label="Shade" />
            </button>
          ))}
        </div>
        <div>
          <MapLoader
            citywide
            items={stations.map((c) => ({ ...c, layer: c.water ? "Water" : "Shade" }))}
            focus={area ? stations[0]?.point : undefined}
            cells={area ? undefined : cells}
          />
          <small>
            {area || (query ? "Matching areas" : "Karachi")} · {stations.length} station{" "}
            {stations.length === 1 ? "record" : "records"} · Planning grid and placement scores are citywide.
          </small>
          {stations.map((s) => (
            <p key={s.id}>
              {s.name} · {s.state}
            </p>
          ))}
        </div>
      </div>
      <ul className="row wrap" aria-label="Coverage legend">
        <li>Good · up to 500 m</li>
        <li>Limited · over 500 m to 1 km</li>
        <li>Shortage · over 1 km or no confirmed station</li>
      </ul>
      {!!cells.length && <ZoneDepth cells={cells} />}
      <AnimatedDisclosure label="Coverage by zone">
        <ul>
          {cells.map(({ zone, classification, nearestM }) => (
            <li key={zone.id}>
              {zone.id} · Demand {zone.demand}/100 · {classification} ·{" "}
              {nearestM === null ? "No confirmed station" : metres(nearestM)}
            </li>
          ))}
        </ul>
      </AnimatedDisclosure>
      <h2>Candidate water stations</h2>
      <p>Each score ranks potential locations for field review. The input factors use demo data.</p>
      {!candidates.length && <p>No screened candidate</p>}
      {candidates.map(({ id, siteName, score, contributions, nearestM }) => (
        <article className="entry" key={id}>
          <h3>
            {siteName} · {score.toFixed(1)} / 100
          </h3>
          <p>Suggested facility · Water point</p>
          <p>Nearest confirmed station · {nearestM === null ? "None in dataset" : metres(nearestM)}</p>
          <small>
            Population {contributions.population.toFixed(1)} · Gap {contributions.gap} · Activity{" "}
            {contributions.activity.toFixed(1)} · Demand {contributions.demand.toFixed(1)}
          </small>
        </article>
      ))}
    </section>
  );
}
