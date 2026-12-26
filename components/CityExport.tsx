"use client";
import { useState, useEffect, useRef } from "react";
import { CustomPopover } from "./Disclosure";
import { Glide } from "./Motion";
import { Tap } from "./OverviewControls";
import { notify } from "./Feedback";
import { usePreview } from "./demo/Preview";
import { stamp } from "./demo/fixtures";
import { stationTotals, waterStatus } from "@/lib/engine/stations";
import { listOperators } from "@/lib/operations";
import { getSupplySnapshot } from "@/lib/stock";
import type { StationStockSnapshot } from "@/lib/queries";
import type { Sheet } from "@/lib/cityDownload";

const flag = (v?: boolean | null) => (v == null ? "Unknown" : v ? "Yes" : "No");
export function CityExport() {
  const [open, set] = useState(false);
  return (
    <CustomPopover className="city-export" label="Export city report" onChange={set}>
      {open && <ExportForm />}
    </CustomPopover>
  );
}
function ExportForm() {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { camps, issues, events, weather, live, assignedId } = usePreview();
  const [format, setFormat] = useState("PDF"),
    [omit, exclude] = useState<string[]>([]),
    [start, from] = useState(""),
    [end, to] = useState(""),
    [progress, set] = useState(0),
    [error, fail] = useState("");
  const period = (t: string) =>
    (!start || Date.parse(t) >= Date.parse(start + "T00:00:00+05:00")) &&
    (!end || Date.parse(t) <= Date.parse(end + "T23:59:59.999+05:00"));
  const reports = issues.filter((r) => (!live || r.version !== undefined) && period(r.created)),
    cleanups = events.filter((e) => period(e.start));
  const station = (id: string) => camps.find((c) => c.id === id)?.name ?? "Station unavailable";
  const source = live
    ? camps.some((c) => c.record?.isDemo) || reports.some((r) => r.isDemo) || cleanups.some((e) => e.isDemo)
      ? "Database incl. demo"
      : "Database"
    : "Demo";
  const totals = stationTotals(camps);
  const groups = [...new Set(camps.map((c) => c.area))].sort();
  const attention = camps.filter((c) => waterStatus(c) !== "Available");
  const sheets: Sheet[] = [
    {
      name: "Summary",
      headers: ["Metric", "Value"],
      rows: [
        ["Stations", camps.length],
        ["Open", camps.filter((c) => c.open).length],
        ["Confirmed water", totals.water],
        ["Shade or cooling", totals.shade],
        ["Pending reports", reports.filter((r) => r.status === "Pending").length],
        ["Water availability", camps.length ? ((100 * totals.water) / camps.length).toFixed(1) + "%" : "N/A"],
        ["Reports submitted", reports.length],
        ["Resolved", reports.filter((r) => r.status === "Resolved").length],
        ["Cleanup events", cleanups.length],
        ["Registrations", cleanups.reduce((a, c) => a + c.count, 0)],
        ["Source", source],
        ["Scope", "Current snapshot. Dates filter report creation, event start and restock requests only."],
      ],
    },
    {
      name: "Stations",
      headers: [
        "Station",
        "Area",
        "Address",
        "Type",
        "Latitude",
        "Longitude",
        "Hours PKT",
        "State",
        "Last check PKT",
        "Age (min)",
        "Water status",
        "Record",
      ],
      rows: camps.map((c) => {
        const r = c.record ?? c.previewRecord;
        return [
          c.name,
          c.area,
          r?.address ?? "Unknown",
          r?.kind ?? "Unknown",
          ...c.point,
          c.hours,
          c.state,
          c.checkedAt ? stamp(new Date(c.checkedAt).toISOString()) : "Unknown",
          c.age ?? "Unknown",
          waterStatus(c),
          !live || r?.isDemo ? "Demo" : "Database",
        ];
      }),
    },
    {
      name: "Facilities",
      headers: ["Station", "Water", "Shade", "Cooling", "First aid", "ORS packets"],
      rows: camps.map((c) => {
        const r = c.record ?? c.previewRecord;
        return [c.name, flag(c.water), flag(r?.shade), flag(r?.cooling), flag(r?.aid), flag(r?.ors)];
      }),
    },
    {
      name: "Areas",
      headers: ["Area", "Stations", "Open", "Confirmed water", "Shade or cooling"],
      rows: groups.map((g) => {
        const rows = camps.filter((c) => c.area === g),
          t = stationTotals(rows);
        return [g, rows.length, rows.filter((c) => c.open).length, t.water, t.shade];
      }),
    },
    {
      name: "Reports",
      headers: ["Category", "Area", "Severity", "Status", "Submitted PKT", "Updated PKT"],
      rows: reports.map((r) => [r.name, r.area, r.severity, r.status, stamp(r.created), stamp(r.updated)]),
    },
    {
      name: "Cleanups",
      headers: ["Event", "Venue", "Start PKT", "End PKT", "Status", "Joined", "Capacity"],
      rows: cleanups.map((c) => [
        c.name,
        c.area,
        stamp(c.start),
        stamp(c.end),
        c.status,
        c.count,
        c.capacity,
      ]),
    },
    {
      name: "Weather",
      headers: [
        "Source",
        "Observation PKT",
        "Temp C",
        "Feels C",
        "Heat index C",
        "Humidity %",
        "Band",
        "Stale",
      ],
      rows: weather
        ? [
            [
              weather.source,
              weather.modelTime ? stamp(weather.modelTime) : "Unknown",
              weather.tempC ?? "N/A",
              weather.feelsC ?? "N/A",
              weather.heatIndexC ?? "N/A",
              weather.rhPct ?? "N/A",
              weather.band ?? "N/A",
              flag(weather.isStale),
            ],
          ]
        : [["Unavailable"]],
    },
    {
      name: "Attention",
      headers: ["Type", "Name", "Area", "Reason"],
      rows: [
        ...attention.map((c) => ["Station", c.name, c.area, waterStatus(c)]),
        ...reports
          .filter(
            (r) =>
              r.status === "Pending" ||
              (r.severity.toLowerCase() === "high" && !["Resolved", "Rejected"].includes(r.status)),
          )
          .map((r) => ["Report", r.name, r.area, r.status + " / " + r.severity]),
      ],
    },
    {
      name: "Assignments",
      headers: ["Station", "Assigned operators"],
      rows: live ? [] : assignedId ? [[station(assignedId), 1]] : [],
    },
    {
      name: "Inventory",
      headers: [
        "Station",
        "Item",
        "Quantity",
        "Low threshold",
        "Used (last 2 hours)",
        "Alert",
        "Updated PKT",
      ],
      rows: [],
    },
    { name: "Restocks", headers: ["Station", "Item", "Amount", "Status", "Requested PKT"], rows: [] },
  ];
  const selected = sheets.filter((s) => !omit.includes(s.name));
  const invalid = !!start && !!end && start > end;
  async function download() {
    set(5);
    fail("");
    try {
      const meta =
        source +
        "  /  Generated " +
        stamp(new Date().toISOString()) +
        "  /  Reports, events & requests: " +
        (start || "earliest") +
        " to " +
        (end || "latest") +
        " PKT";
      const assignment = selected.find((s) => s.name === "Assignments");
      if (live && assignment) {
        const result = await listOperators();
        if (!result.ok || !result.data)
          throw Error("Assignments unavailable. Retry or deselect Assignments.");
        const ids = result.data.map((r) => r.station_id);
        assignment.rows = [...new Set(ids)].map((id) => [
          id ? station(id) : "Unassigned",
          ids.filter((x) => x === id).length,
        ]);
      }
      const inventory = selected.find((s) => s.name === "Inventory"),
        requests = selected.find((s) => s.name === "Restocks");
      if (inventory || requests) {
        let stock: StationStockSnapshot | undefined;
        if (live) {
          const result = await getSupplySnapshot();
          if (!result.ok) throw Error("Stock unavailable. Retry or deselect Inventory and Restocks.");
          stock = result.data;
        }
        if (inventory)
          inventory.rows = stock
            ? stock.inventory.map((i) => [
                station(i.stationId),
                i.item,
                i.qty,
                i.lowQty,
                stock!.movements
                  .filter((m) => m.kind === "usage" && i.stationId === m.stationId && i.item === m.item)
                  .reduce((a, m) => a - m.delta, 0),
                i.qty <= i.lowQty ? "Low" : "OK",
                stamp(i.updatedAt),
              ])
            : [["Unavailable in preview"]];
        if (requests)
          requests.rows = stock
            ? stock.restocks
                .filter((r) => period(r.createdAt))
                .map((r) => [station(r.stationId), r.item, r.amount, r.state, stamp(r.createdAt)])
            : [["Unavailable in preview"]];
      }
      const { cityFile } = await import("@/lib/cityDownload");
      const blob = await cityFile(format, selected, meta, set);
      if (!mounted.current) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        "HeatGrid-Karachi-" +
        source.split(" ")[0] +
        "." +
        (format === "Excel" ? "xlsx" : format.toLowerCase());
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      notify("City report generated.", "success");
      set(100);
    } catch (e) {
      fail(e instanceof Error && e.message.includes("deselect") ? e.message : "Export failed. Try again.");
      set(0);
    }
  }
  const busy = progress > 0 && progress < 100;
  return (
    <div className="stack city-form">
      <small>{source} · Karachi, PKT · Current station and inventory snapshot</small>
      <Glide selected={format}>
        {["PDF", "Excel", "CSV"].map((f) => (
          <button
            key={f}
            disabled={busy}
            aria-pressed={format === f}
            onClick={() => {
              setFormat(f);
              set(0);
            }}
          >
            {f}
          </button>
        ))}
      </Glide>
      <fieldset disabled={busy} className="stack" onChange={() => set(0)}>
        <legend>Reports, cleanup starts & restock requests</legend>
        <div className="row wrap">
          <label className="field">
            From
            <input type="date" value={start} onChange={(e) => from(e.target.value)} />
          </label>
          <label className="field">
            Through
            <input type="date" value={end} onChange={(e) => to(e.target.value)} />
          </label>
        </div>
        {invalid && <p role="alert">Choose an end date on or after the start.</p>}
        <div className="city-sections">
          {sheets.map((s) => (
            <label key={s.name}>
              <input
                type="checkbox"
                checked={!omit.includes(s.name)}
                onChange={(e) =>
                  exclude(e.target.checked ? omit.filter((n) => n !== s.name) : [...omit, s.name])
                }
              />
              {s.name}
            </label>
          ))}
        </div>
      </fieldset>
      <small>
        Preview · {selected.length} sections · {camps.length} stations · {reports.length} reports ·{" "}
        {cleanups.length} cleanups.{" "}
        {live
          ? "Assignment counts and stock are fetched at download."
          : "Inventory and restocks unavailable in demo."}
      </small>
      <CustomPopover className="export-preview" label="Preview selected tables">
        {selected.map((s) => (
          <div key={s.name}>
            <strong>{s.name}</strong>
            <p>{s.headers.join(" · ")}</p>
            {s.rows.slice(0, 2).map((r, i) => (
              <small key={i}>{r.join(" · ")}</small>
            ))}
          </div>
        ))}
      </CustomPopover>
      {error && <p role="alert">{error}</p>}
      {busy && <progress value={progress} max={100} />}
      <Tap disabled={invalid || !selected.length} busy={busy} onClick={download}>
        {busy ? "Generating…" : progress === 100 ? "Download again" : "Download " + format}
      </Tap>
      <span role="status">{progress === 100 ? "Report generated" : ""}</span>
    </div>
  );
}
