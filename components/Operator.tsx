"use client";
import { CivicQueue } from "./Civic";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Clock3,
  Droplet,
  MapPin,
  ShieldPlus,
  Snowflake,
  Tent,
  TreePalm,
  PackageCheck,
  ChevronRight,
  ArrowUpRight,
  ClipboardCheck,
} from "lucide-react";
import { stationStatuses, type StationResources } from "@/lib/types";
import { confirmStation } from "@/lib/relief";
import { waterStatus } from "@/lib/engine/stations";
import { checkLabel, stamp, titleCase, available, status } from "./demo/fixtures";
import { usePreview } from "./demo/Preview";
import { useMutation } from "./useMutation";
import { notify } from "./Feedback";
import { SearchBox } from "./Controls";
import { Glide } from "./Motion";
import { CustomSelect } from "./CustomSelect";
import { MapLoader } from "./MapLoader";
import { ScreenHeading } from "./ScreenHeading";
import { StationDetailsForm, StationOccupancy } from "./StationAdministration";
import { StockPanel } from "./StockPanel";
import { DataNotice } from "./DataNotice";
import { Availability } from "./Shared";
import { Tap, Tally } from "./OverviewControls";

const resources = [
  ["water", "Drinking water", Droplet],
  ["shade", "Shade", TreePalm],
  ["cooling", "Cooling", Snowflake],
  ["ors", "ORS packets", PackageCheck],
  ["aid", "First aid", ShieldPlus],
] as const;
export function Operator() {
  const { camps, setCamps, assignedId, live } = usePreview();
  const [selected, select] = useState<string>(),
    [filter, setFilter] = useState("All"),
    [query, search] = useState("");
  const detail = useRef<HTMLElement>(null);
  const mutation = useMutation();
  const camp = camps.find((c) => c.id === (selected ?? assignedId)) ?? (!selected ? camps[0] : undefined);
  const record = live ? camp?.record : camp?.previewRecord;
  if (!camp || !record)
    return live?.data.relief.status === "loading" ? null : (
      <div className="panel" role="alert">
        <CivicQueue view="Operator" />
        Station unavailable.{" "}
        {selected && (
          <button className="plain" onClick={() => select(undefined)}>
            Return to stations
          </button>
        )}
      </div>
    );
  const assigned = assignedId === camp.id;
  const needsCheck = (c: typeof camp) => ["Stale", "Check first", "Unconfirmed"].includes(status(c));
  const rows = camps.filter(
    (c) =>
      (c.name + " " + c.area).toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "All" || (filter === "To check" ? needsCheck(c) : waterStatus(c) === "Available")),
  );
  const counts = [
    ["Stations", camps.length, Tent],
    ["Water available", camps.filter((c) => waterStatus(c) === "Available").length, Droplet],
    ["Need a check", camps.filter(needsCheck).length, Clock3],
    ["Closed", camps.filter((c) => ["closed", "temporary"].includes(c.state)).length, MapPin],
  ] as const;
  function choose(id: string) {
    if (mutation.pending) return;
    select(id);
    mutation.clear();
    if (matchMedia("(max-width: 740px)").matches)
      detail.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth",
      });
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!record || !camp || mutation.pending) return;
    const data = new FormData(e.currentTarget);
    const state = stationStatuses.find((x) => x === data.get("status"));
    if (!state) return;
    const flags = {} as StationResources;
    for (const [key] of resources) {
      const value = data.get(key);
      if (!["yes", "no", "unknown"].includes(String(value))) return;
      flags[key] = value === "unknown" ? null : value === "yes";
    }
    if (live) {
      await mutation.run(
        () =>
          confirmStation({ stationId: camp.id, expectedVersion: record.version, status: state, ...flags }),
        live.refresh,
        camp.name + " status confirmed.",
      );
      return;
    }
    const checkedAt = Date.now();
    setCamps((old) =>
      old.map((c) =>
        c.id !== camp.id
          ? c
          : {
              ...c,
              open: state === "open",
              state,
              water: flags.water,
              shade:
                flags.shade || flags.cooling
                  ? true
                  : flags.shade === null || flags.cooling === null
                    ? null
                    : false,
              age: 0,
              checkedAt,
              source: "operator",
              previewRecord: {
                ...record,
                ...flags,
                status: state,
                checkedAt: new Date(checkedAt).toISOString(),
                version: record.version + 1,
              },
            },
      ),
    );
    notify(camp.name + " updated in preview.", "success");
  }
  return (
    <div className="station-desk">
      <ScreenHeading section="Operator" title="Stations" />
      <CivicQueue view="Operator" />
      <div className="desk-totals">
        {counts.map(([label, value, Icon]) => (
          <div className="panel" key={label}>
            <Icon size={20} />
            <div>
              <small>{label}</small>
              <strong>
                <Tally value={value} />
              </strong>
            </div>
          </div>
        ))}
      </div>
      <div className="desk-layout">
        <section className="panel desk-directory">
          <div className="row between">
            <h2>Station directory</h2>
            <span className="badge" aria-live="polite">
              {rows.length} / {camps.length}
            </span>
          </div>
          <SearchBox label="Search by name or area" value={query} onChange={search} />
          <Glide selected={filter}>
            {["All", "To check", "Water"].map((name) => (
              <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>
                {name}
              </button>
            ))}
          </Glide>
          <div className="desk-list">
            {rows.map((c) => (
              <button
                key={c.id}
                disabled={mutation.pending}
                aria-pressed={camp.id === c.id}
                onClick={() => choose(c.id)}
              >
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {c.area}
                    {c.id === assignedId ? " · Assigned" : ""}
                  </small>
                </span>
                <ChevronRight size={16} />
                <span>
                  <Availability camp={c} />
                  <small>{checkLabel(c)}</small>
                </span>
              </button>
            ))}
            {!rows.length && (
              <p>
                No matches.{" "}
                <button
                  className="text-link"
                  onClick={() => {
                    search("");
                    setFilter("All");
                  }}
                >
                  Clear filters
                </button>
              </p>
            )}
          </div>
        </section>
        <section className="panel desk-detail" ref={detail} aria-label="Selected station">
          <header className="row between wrap">
            <div>
              <div className="row wrap">
                <h2>{camp.name}</h2>
                <Availability camp={camp} />
              </div>
              <small>
                {camp.area} · {titleCase(record.kind.replaceAll("_", " "))}
                {record.isDemo ? " · Demo" : ""}
                {assigned ? " · Assigned" : ""}
              </small>
            </div>
            <StationDetailsForm station={record} key={camp.id} />
          </header>
          <div className="desk-map">
            <MapLoader
              citywide
              selected={camp.id}
              focus={camp.point}
              onSelect={choose}
              items={camps.map((c) => ({
                ...c,
                layer: c.water ? "Water" : "Shade",
                inactive: !available(c),
                detail: checkLabel(c),
              }))}
            />
          </div>
          <div className="desk-info">
            <span>
              <MapPin size={15} />
              {record.address}
            </span>
            <span>
              <Clock3 size={15} />
              {camp.hours || "Hours unknown"}
            </span>
            <Link href="/">
              City map <ArrowUpRight size={14} />
            </Link>
          </div>
          <form onSubmit={save} key={camp.id + ":" + record.version} onChange={mutation.clear}>
            <div className="row between wrap">
              <h3 className="row">
                <ClipboardCheck size={17} />
                Station check
              </h3>
              <small>
                {camp.checkedAt ? stamp(new Date(camp.checkedAt).toISOString()) : "No previous check"}
              </small>
            </div>
            <div className="desk-fields">
              <label className="field">
                <span>
                  <Tent size={15} />
                  Operating status
                </span>
                <CustomSelect name="status" defaultValue={camp.state}>
                  {stationStatuses.map((s) => (
                    <option key={s} value={s}>
                      {titleCase(s)}
                    </option>
                  ))}
                </CustomSelect>
              </label>
              {resources.map(([key, label, Icon]) => (
                <label key={key} className="field">
                  <span>
                    <Icon size={15} />
                    {label}
                  </span>
                  <CustomSelect
                    name={key}
                    defaultValue={record[key] == null ? "unknown" : record[key] ? "yes" : "no"}
                  >
                    <option value="yes">Available</option>
                    <option value="no">Unavailable</option>
                    <option value="unknown">Unknown</option>
                  </CustomSelect>
                </label>
              ))}
            </div>
            <div className="desk-submit">
              <small>Confirm only what you checked at {camp.name}. Mark anything else as unknown.</small>
              <Tap type="submit" busy={mutation.pending} disabled={live?.data.sync.connection === "offline"}>
                {live ? "Confirm station status" : "Update demo station"}
              </Tap>
            </div>
            {mutation.message && (
              <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>
            )}
          </form>
        </section>
      </div>
      {live && assigned && (
        <div className="desk-extra" key={camp.id}>
          <div className="panel">
            <StationOccupancy stationId={camp.id} />
          </div>
          <div className="panel supplies">
            <StockPanel stationId={camp.id} />
          </div>
        </div>
      )}
    </div>
  );
}
