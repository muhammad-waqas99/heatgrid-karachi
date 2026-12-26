"use client";
import { staleMinutes } from "@/lib/engine/stations";
import { AnimatedDisclosure } from "./Disclosure";
import { CustomSelect, SearchableCombobox } from "./CustomSelect";

import { createCleanup, getCleanupRoster, manageCleanup, reviewReport } from "@/lib/city";
import type { CleanupParticipant } from "@/lib/database.types";
import { confirmStation } from "@/lib/relief";
import { stationStatuses, type StationResources } from "@/lib/types";
import { useActionId, useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";
import { StockPanel } from "./StockPanel";
import { Forecast } from "./Forecast";
import { CleanupChecklist } from "./CleanupChecklist";
import { CoveragePanel } from "./CoveragePanel";
import {
  StationDetailsForm,
  StationOccupancy,
  OperatorAssignments,
  PartnerDirectory,
} from "./StationAdministration";
import { ReliefRequestQueue } from "./CitizenTools";
import { Analytics, Resources } from "./Charts";
import { CalendarDays, ClipboardList, Download, Droplet, Clock3 } from "lucide-react";
import { SearchBox, ConfirmAction } from "./Controls";
import { Metric, StationChart, RecordTable } from "./Dashboard";
import { MapLoader } from "./MapLoader";
import { Glide, useEntrance } from "./Motion";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePreview } from "./demo/Preview";
import { available, checkLabel, stamp, titleCase, type Cleanup, type Report } from "./demo/fixtures";
import { Availability, resourceLabel } from "./Shared";
import { ScreenHeading } from "./ScreenHeading";

export function Operator() {
  const { camps, setCamps, assignedId, live } = usePreview();
  const [selectedId, select] = useState<string>();
  const camp =
    camps.find((item) => item.id === (selectedId ?? assignedId)) ?? (!selectedId ? camps[0] : undefined);
  const assigned = camp?.id === assignedId;
  const [saved, setSaved] = useState(false);
  const mutation = useMutation();
  if (!camp && live?.data.relief.status === "loading") return null;
  if (!camp)
    return (
      <p role="alert">
        Station unavailable.{" "}
        {selectedId && (
          <button className="plain" onClick={() => select(undefined)}>
            Return to station list
          </button>
        )}
      </p>
    );
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const record = camp?.record;
    if (live && camp && record) {
      const status = stationStatuses.find((item) => item === data.get("status"));
      if (!status) return;
      const resources = (key: keyof StationResources) => {
        const value = data.get(key);
        return value === "unknown" ? null : value === "yes";
      };
      await mutation.run(
        () =>
          confirmStation({
            stationId: camp.id,
            expectedVersion: record.version,
            status,
            water: resources("water"),
            shade: resources("shade"),
            cooling: resources("cooling"),
            ors: resources("ors"),
            aid: resources("aid"),
          }),
        live.refresh,
        camp.name + " status confirmed.",
      );
      return;
    }
    const checkedAt = Date.now();
    setCamps((previous) =>
      previous.map((item) =>
        item.id === camp?.id
          ? {
              ...item,
              open: data.has("open"),
              state: data.has("open") ? "open" : "closed",
              source: "operator",
              water: data.has("water"),
              shade: data.has("shade"),
              age: 0,
              checkedAt,
            }
          : item,
      ),
    );
    setSaved(true);
  }
  return (
    <>
      <ScreenHeading section="Operator · Station status" title={camp.name} />
      <div className="operator-picker panel">
        <div className="field">
          <strong>Choose station</strong>
          <SearchableCombobox
            label="Choose station"
            value={camp.id}
            disabled={mutation.pending}
            options={camps.map((c) => ({
              value: c.id,
              label: c.name,
              area: c.area + (c.id === assignedId ? " · Assigned" : ""),
            }))}
            choose={(id) => {
              select(id);
              setSaved(false);
              mutation.clear();
            }}
          />
        </div>
        <small>
          {assigned ? "Assigned station" : "Status and resources only"} · Confirm only what you have checked
          at this location.
        </small>
      </div>
      <div className="station-summary">
        <div>
          <small>Operating status</small>
          <Availability camp={camp} />
        </div>
        <div>
          <small>Drinking water</small>
          <strong>{resourceLabel(camp.water)}</strong>
        </div>
        <div>
          <small>Shade or cooling</small>
          <strong>{resourceLabel(camp.shade)}</strong>
        </div>
        <div>
          <small>Last check</small>
          <strong>{checkLabel(camp)}</strong>
        </div>
      </div>
      <div className="split operator-status">
        <section className="stack">
          <h2>{camp.area}</h2>
          <p>
            {camp.hours || "Operating hours unknown"}
            {camp.record?.isDemo && " · Demo station"}
          </p>
          {!available(camp) && (
            <DataNotice>Check current opening hours and supplies before confirming this station.</DataNotice>
          )}
          {camp.checkedAt && <small>Last confirmed {stamp(new Date(camp.checkedAt).toISOString())}</small>}
          <MapLoader
            citywide
            items={[{ ...camp, layer: camp.water ? "Water" : "Shade" }]}
            focus={camp.point}
          />
          <Resources camps={[camp]} />
          <Link className="text-link" href="/">
            Explore Karachi
          </Link>
        </section>
        <form
          key={camp.id + ":" + camp.record?.version}
          className="panel stack"
          onSubmit={save}
          onChange={() => {
            setSaved(false);
            mutation.clear();
          }}
        >
          <h2>Confirm station status</h2>
          {live && camp.record ? (
            <>
              <label className="field">
                Operating status
                <CustomSelect name="status" defaultValue={camp.state}>
                  {stationStatuses.map((status) => (
                    <option key={status} value={status}>
                      {titleCase(status)}
                    </option>
                  ))}
                </CustomSelect>
              </label>
              {(["water", "shade", "cooling", "ors", "aid"] as const).map((resource) => {
                const value = camp.record?.[resource];
                return (
                  <label className="field" key={resource}>
                    {resource === "ors" ? "ORS" : resource === "aid" ? "First aid" : titleCase(resource)}
                    <CustomSelect
                      name={resource}
                      defaultValue={value == null ? "unknown" : value ? "yes" : "no"}
                    >
                      <option value="unknown">Unknown</option>
                      <option value="yes">Available</option>
                      <option value="no">Unavailable</option>
                    </CustomSelect>
                  </label>
                );
              })}
            </>
          ) : (
            <>
              <label className="row">
                <input type="checkbox" name="open" defaultChecked={camp.open} />
                Station open
              </label>
              <label className="row">
                <input type="checkbox" name="water" defaultChecked={camp.water === true} />
                Water available
              </label>
              <label className="row">
                <input type="checkbox" name="shade" defaultChecked={camp.shade === true} />
                Shade available
              </label>
            </>
          )}
          <button className="btn" disabled={mutation.pending}>
            {mutation.pending ? "Updating…" : live ? "Confirm station status" : "Update demo station"}
          </button>
          {mutation.message && (
            <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>
          )}
          {saved && <p role="status">Updated in this demo. The map now reflects this check.</p>}
        </form>
      </div>
      {live && assigned && camp.record && (
        <div className="split mt-4">
          <StationDetailsForm station={camp.record} />
          <StationOccupancy key={camp.id} stationId={camp.id} />
        </div>
      )}
      {live && assigned && (
        <div className="panel supplies">
          <StockPanel stationId={camp.id} />
        </div>
      )}
    </>
  );
}

function Schedule({ report }: { report: Report }) {
  const { setEvents, setIssues, live } = usePreview();
  const actionId = useActionId();
  const mutation = useMutation();
  const [error, setError] = useState("");
  const [startTime, setStartTime] = useState("");
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const start = String(data.get("start")) + ":00+05:00";
    const end = String(data.get("end")) + ":00+05:00";
    const name = String(data.get("name")).trim();
    const area = String(data.get("venue")).trim();
    if (!area || !name || !(Date.parse(start) > Date.now() && Date.parse(end) > Date.parse(start))) {
      return setError("Enter a title, a public venue and a future start followed by a later end.");
    }
    setError("");
    if (live) {
      if (report.version === undefined) return;
      const input = {
        reportId: report.id,
        expectedReportVersion: report.version,
        title: name,
        venue: area,
        lat: Number(report.point[0].toFixed(3)),
        lng: Number(report.point[1].toFixed(3)),
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(end).toISOString(),
        capacity: Number(data.get("capacity")),
      };
      const id = actionId(input);
      await mutation.run(() => createCleanup({ ...input, id }), live.refresh, "Cleanup scheduled.");
      return;
    }
    const event: Cleanup = {
      id: crypto.randomUUID(),
      report: report.id,
      point: report.point,
      name,
      area,
      start,
      end,
      capacity: Number(data.get("capacity")),
      count: 0,
      joined: false,
      status: "Scheduled",
    };
    setEvents((previous) => [event, ...previous]);
    setIssues((previous) =>
      previous.map((item) =>
        item.id === report.id ? { ...item, status: "Scheduled", updated: new Date().toISOString() } : item,
      ),
    );
  }
  return (
    <AnimatedDisclosure label="Schedule a cleanup">
      <form className="stack panel" onSubmit={create}>
        <label className="field">
          Event title
          <input name="name" maxLength={100} required />
        </label>
        <label className="field">
          Meeting place at the report pin
          <input name="venue" defaultValue={report.area} maxLength={100} required />
        </label>
        <label className="field">
          Starts in Karachi
          <input
            type="datetime-local"
            name="start"
            required
            onChange={(event) => setStartTime(event.target.value)}
          />
        </label>
        <label className="field">
          Ends in Karachi
          <input type="datetime-local" name="end" required />
        </label>
        {live && startTime && <Forecast startsAt={startTime + ":00+05:00"} />}
        <label className="field">
          Volunteer capacity
          <input type="number" name="capacity" min="1" step="1" required />
        </label>
        {error && <p role="alert">{error}</p>}
        {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
        <button className="btn" disabled={mutation.pending}>
          {mutation.pending ? "Scheduling…" : live ? "Schedule cleanup" : "Create demo cleanup"}
        </button>
      </form>
    </AnimatedDisclosure>
  );
}

function Moderation({ reports }: { reports: Report[] }) {
  const { setIssues, live } = usePreview();
  const mutation = useMutation();

  async function review(report: Report, status: "Verified" | "Rejected") {
    const { id, version } = report;
    if (live) {
      if (version === undefined) return;
      await mutation.run(
        () =>
          reviewReport({
            id,
            expectedVersion: version,
            action: status === "Verified" ? "verify" : "reject",
          }),
        live.refresh,
        "Report " + status.toLowerCase() + ".",
      );
      return;
    }
    setIssues((previous) =>
      previous.map((item) =>
        item.id === id && item.status === "Pending"
          ? { ...item, status, updated: new Date().toISOString() }
          : item,
      ),
    );
  }
  return (
    <section className="stack">
      <h2>Report review</h2>
      <p>Check for duplicates, sensitive details and a suitable public location before verification.</p>
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
      {!reports.length && (!live || live.admin.status === "ready") && <p>No reports to review.</p>}
      {reports.map((item) => (
        <article key={item.id} className="entry">
          <small>
            {item.status} · {item.severity} severity · {stamp(item.created)}
            {item.isDemo && " · Demo report"}
          </small>
          <h3>
            <Link href={"/reports/" + item.id}>
              {item.name} · {item.area}
            </Link>
          </h3>
          <p>{item.description}</p>
          {item.status === "Pending" && (
            <div className="row">
              <button className="btn" disabled={mutation.pending} onClick={() => review(item, "Verified")}>
                Verify
              </button>
              <ConfirmAction
                label="Reject report"
                name={item.name + " · " + item.area}
                busy={mutation.pending}
                accept={() => review(item, "Rejected")}
              />
            </div>
          )}
          {item.status === "Verified" && <Schedule report={item} />}
        </article>
      ))}
    </section>
  );
}

function ManageEvents() {
  const { events, setEvents, setIssues, live } = usePreview();
  const mutation = useMutation();
  const [error, setError] = useState("");
  async function manage(event: Cleanup, complete: boolean, now: Date, summary?: string) {
    setError("");
    if (complete && (!summary || now.getTime() < Date.parse(event.start))) {
      return setError("Completion requires a summary and an event that has started.");
    }
    if (live) {
      if (event.version === undefined) return;
      const request = { id: event.id, expectedVersion: event.version };
      await mutation.run(
        () =>
          complete && summary
            ? manageCleanup({ ...request, action: "complete", summary })
            : manageCleanup({ ...request, action: "cancel" }),
        live.refresh,
        complete ? "Cleanup completed and report resolved." : "Cleanup cancelled.",
      );
      return;
    }
    setEvents((previous) =>
      previous.map((item) =>
        item.id === event.id ? { ...item, status: complete ? "Completed" : "Cancelled", summary } : item,
      ),
    );
    setIssues((previous) =>
      previous.map((item) =>
        item.id === event.report
          ? { ...item, status: complete ? "Resolved" : "Verified", updated: now.toISOString() }
          : item,
      ),
    );
  }
  return (
    <section className="stack">
      <h2>Cleanup coordination</h2>
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
      {!events.length && (!live || live.data.publicLayers.status === "ready") && (
        <p>No cleanup events yet.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {events.map((event) => (
        <article key={event.id} className="entry">
          <h3>
            <Link href={"/cleanups/" + event.id}>{event.name}</Link>
          </h3>
          <p>
            {event.status} · {stamp(event.start)} · {event.count} of {event.capacity} joined
          </p>
          {live && <Roster id={event.id} />}
          {live && (
            <AnimatedDisclosure label="Crew checklist">
              <CleanupChecklist eventId={event.id} admin active={event.status === "Scheduled"} />
            </AnimatedDisclosure>
          )}
          {event.status === "Scheduled" && (!live || event.version !== undefined) && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                manage(event, true, new Date(), String(new FormData(e.currentTarget).get("summary")).trim());
              }}
            >
              <label className="field">
                Completion note
                <textarea required maxLength={500} name="summary" />
              </label>
              <div className="row wrap">
                <button className="btn" disabled={mutation.pending}>
                  Complete and resolve
                </button>
                <ConfirmAction
                  label="Cancel event"
                  name={event.name}
                  busy={mutation.pending}
                  accept={() => manage(event, false, new Date())}
                />
              </div>
            </form>
          )}
          {event.summary && <p>{event.summary}</p>}
        </article>
      ))}
    </section>
  );
}

export function Admin() {
  const { camps, issues, events, live, clock } = usePreview();
  const [area, setArea] = useState(""),
    [state, setState] = useState(""),
    [query, setQuery] = useState(""),
    [term, setTerm] = useState(""),
    [days, setDays] = useState(0),
    [order, setOrder] = useState("Newest"),
    [sort, setSort] = useState("Default");
  const [filter, setFilter] = useState("");
  const reviews = issues
    .filter(
      (i) =>
        (!live || i.version !== undefined) &&
        (!filter || filter === i.status) &&
        (!days || Date.parse(i.created) >= clock - days * 86400000) &&
        (i.name + " " + i.area + " " + i.description).toLowerCase().includes(term.trim().toLowerCase()),
    )
    .sort((a, b) => (Date.parse(b.created) - Date.parse(a.created)) * (order === "Newest" ? 1 : -1));
  const [tab, setTab] = useState("Stations");
  const [stale, setStale] = useState(false);
  const [selectedStation, setSelectedStation] = useState("");
  const dashboard = useRef<HTMLDivElement>(null);
  useEntrance(dashboard, tab, ".plot,.entry");
  const pending = issues.filter((item) => item.status === "Pending").length;
  const scheduled = events.filter((event) => event.status === "Scheduled").length;
  const open = camps.filter((camp) => camp.open).length;
  const stationsReady = !live || Boolean(live.data.relief.data);
  const reportsReady = !live || Boolean(live.admin.data);
  const eventsReady = !live || Boolean(live.data.publicLayers.data);
  const hasSnapshot = stationsReady && reportsReady && eventsReady;
  const showAnalytics =
    (tab === "Stations" && stationsReady) ||
    (tab === "Reports" && reportsReady) ||
    (tab === "Cleanups" && eventsReady);
  function downloadSummary() {
    const rows = [
      ["Metric", "Count"],
      ["Stations", camps.length],
      ["Open stations", open],
      ["Pending reports", pending],
      ["Verified reports", issues.filter((item) => item.status === "Verified").length],
      ["Resolved reports", issues.filter((item) => item.status === "Resolved").length],
      ["Scheduled cleanups", scheduled],
      ["Completed cleanups", events.filter((event) => event.status === "Completed").length],
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.join(",")).join("\n")], { type: "text/csv" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "heatgrid-city-summary.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const visible = camps.filter(
    (c) =>
      (!area || area === c.area) &&
      (!state || c.state === state) &&
      (!stale || (c.age !== null && c.age >= staleMinutes)) &&
      (c.name + " " + c.area).toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (sort === "Name") visible.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "Newest check") visible.sort((a, b) => (a.age ?? Infinity) - (b.age ?? Infinity));
  const active = visible.find((camp) => camp.id === selectedStation);
  return (
    <>
      <div className="row between workspace-title">
        <ScreenHeading section="Admin" title="Karachi operations" />
        {live && hasSnapshot && (
          <button className="btn outline" onClick={downloadSummary}>
            <Download size={17} />
            Download city summary
          </button>
        )}
      </div>
      <div className="metrics">
        <Metric
          icon={Droplet}
          label="Open stations"
          tone="blue"
          value={stationsReady ? open : undefined}
          detail={camps.filter(available).length + " fresh & open"}
        />
        <Metric
          icon={Clock3}
          label="Stale checks"
          tone="rust"
          value={
            stationsReady ? camps.filter((camp) => camp.age !== null && camp.age >= staleMinutes).length : undefined
          }
          detail="At least an hour old"
        />
        <Metric
          icon={ClipboardList}
          label="Pending reports"
          tone="teal"
          value={reportsReady ? pending : undefined}
          detail="Awaiting review"
        />
        <Metric
          icon={CalendarDays}
          label="Cleanups"
          tone="purple"
          value={eventsReady ? scheduled : undefined}
          detail="Scheduled events"
        />
      </div>
      <Glide selected={tab} className="ops-tabs">
        {[
          ...["Overview", "Stations", "Reports", "Cleanups", "Coverage", "Stock"],
          ...(live ? ["Requests", "Operators", "Partners"] : []),
        ].map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </Glide>
      {tab === "Reports" && (
        <div className="toolstrip">
          <SearchBox label="Search reports" value={term} onChange={setTerm} />
          <label className="field status-filter">
            Review status
            <CustomSelect value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All statuses</option>
              {[...new Set(issues.map((i) => i.status))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </CustomSelect>
          </label>
          <label className="field">
            Created
            <CustomSelect value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={0}>All dates</option>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
            </CustomSelect>
          </label>
          <label className="field">
            Sort
            <CustomSelect value={order} onChange={(e) => setOrder(e.target.value)}>
              <option>Newest</option>
              <option>Oldest</option>
            </CustomSelect>
          </label>
          <button
            className="plain"
            onClick={() => {
              setFilter("");
              setDays(0);
              setTerm("");
              setOrder("Newest");
            }}
          >
            Reset filters
          </button>
        </div>
      )}
      {tab === "Overview" && (
        <section className="command-grid">
          <div className="panel stack">
            <div className="row between wrap">
              <h2>Citywide relief</h2>
              <button className="plain" onClick={() => setTab("Coverage")}>
                Explore coverage
              </button>
            </div>
            {stationsReady ? (
              <MapLoader
                citywide
                items={camps.map((c) => ({
                  ...c,
                  layer: c.water ? "Water" : "Shade",
                  inactive: !available(c),
                }))}
                onSelect={(id) => {
                  setQuery("");
                  setState("");
                  setArea("");
                  setStale(false);
                  setSelectedStation(id);
                  setTab("Stations");
                }}
              />
            ) : (
              <DataNotice loading>Loading stations</DataNotice>
            )}
            <h2>Recent report updates</h2>
            {reportsReady ? (
              issues
                .filter((i) => !live || i.version !== undefined)
                .sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated))
                .slice(0, 4)
                .map((i) => (
                  <Link className="update-item" key={i.id} href={"/reports/" + i.id}>
                    <strong>
                      {i.name} · {i.area}
                    </strong>
                    <small>
                      {i.status} · {stamp(i.updated)}
                    </small>
                  </Link>
                ))
            ) : (
              <DataNotice>Reports unavailable</DataNotice>
            )}
            {reportsReady && !issues.length && <p>No recent reports.</p>}
          </div>
          <div className="stack">
            <div className="panel stack">
              <h2>Review queue</h2>
              <button
                className="btn"
                onClick={() => {
                  setTerm("");
                  setDays(0);
                  setFilter("Pending");
                  setTab("Reports");
                }}
              >
                Review pending reports {reportsReady && "(" + pending + ")"}
              </button>
              <button className="btn outline" onClick={() => setTab("Cleanups")}>
                Manage cleanups
              </button>
            </div>
            {stationsReady && (
              <>
                <StationChart
                  camps={camps}
                  onStatus={(v) => {
                    setState(v);
                    setStale(false);
                    setQuery("");
                    setArea("");
                    setSelectedStation("");
                    setTab("Stations");
                  }}
                />
                <Resources camps={camps} />
              </>
            )}
          </div>
          {reportsReady && (
            <div className="report-overview">
              <Analytics tab="Reports" />
            </div>
          )}
        </section>
      )}
      <div className="dashboard" data-section={tab} ref={dashboard}>
        <aside className="analytics" aria-label={tab + " analytics"}>
          {showAnalytics && (
            <>
              <small>
                {live ? "Latest records" : "Sample records"} ·{" "}
                {tab === "Stations"
                  ? "Matching stations"
                  : tab === "Reports"
                    ? "Matching reports"
                    : "Karachi"}
              </small>
              <Analytics tab={tab} reports={reviews} stations={visible} />
            </>
          )}
        </aside>
        <div className="records">
          {live && tab === "Reports" && live.admin.error && (
            <DataNotice error retry={() => void live.refresh()}>
              Report review · {live.admin.error.message} {reportsReady && "Showing last known reports."}
            </DataNotice>
          )}
          {live && tab === "Cleanups" && live.adminCleanups.error && (
            <DataNotice error retry={() => void live.refresh()}>
              Cleanup controls · {live.adminCleanups.error.message}{" "}
              {live.adminCleanups.data && "Showing last known versions."}
            </DataNotice>
          )}
          {live && tab === "Reports" && live.admin.status === "loading" && (
            <DataNotice loading>Loading reports…</DataNotice>
          )}
          {tab === "Reports" && reportsReady && <Moderation reports={reviews} />}
          {tab === "Cleanups" && eventsReady && <ManageEvents />}
          {tab === "Coverage" && <CoveragePanel />}
          {tab === "Stock" && <StockPanel />}
          {tab === "Requests" && <ReliefRequestQueue />}
          {tab === "Operators" && <OperatorAssignments />}
          {tab === "Partners" && <PartnerDirectory />}
          {tab === "Stations" && stationsReady && (
            <section className="stack">
              <div className="row between wrap">
                <h2>Station directory</h2>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={stale}
                    onChange={(e) => {
                      setSelectedStation("");
                      setStale(e.target.checked);
                    }}
                  />
                  Stale checks only
                </label>
              </div>
              <div className="toolstrip" onChange={() => setSelectedStation("")}>
                <SearchBox
                  label="Search stations"
                  value={query}
                  onChange={(v) => {
                    setQuery(v);
                    setSelectedStation("");
                  }}
                />
                <label className="field">
                  Area
                  <CustomSelect value={area} onChange={(e) => setArea(e.target.value)}>
                    <option value="">All areas</option>
                    {[...new Set(camps.map((c) => c.area))].sort().map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </CustomSelect>
                </label>
                <label className="field">
                  Status
                  <CustomSelect value={state} onChange={(e) => setState(e.target.value)}>
                    <option value="">All statuses</option>
                    {stationStatuses.map((a) => (
                      <option value={a} key={a}>
                        {titleCase(a)}
                      </option>
                    ))}
                  </CustomSelect>
                </label>
                <label className="field">
                  Order
                  <CustomSelect value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option>Default</option>
                    <option>Name</option>
                    <option>Newest check</option>
                  </CustomSelect>
                </label>
                <button
                  className="plain"
                  onClick={() => {
                    setArea("");
                    setState("");
                    setQuery("");
                    setStale(false);
                    setSort("Default");
                    setSelectedStation("");
                  }}
                >
                  Reset filters
                </button>
              </div>
              <small role="status">{visible.length} matching stations</small>
              {visible.length > 0 && (
                <MapLoader
                  citywide
                  selected={active?.id}
                  focus={active?.point}
                  onSelect={setSelectedStation}
                  items={visible.map((camp) => ({
                    ...camp,
                    layer: camp.water || !camp.shade ? "Water" : "Shade",
                    inactive: !available(camp),
                  }))}
                />
              )}
              {active && (
                <div className="row wrap between pin-readout">
                  <strong>{active.name}</strong>
                  <span>
                    {active.area} · {active.hours || "Hours unknown"}
                  </span>
                  <small>{checkLabel(active)}</small>
                  <Availability camp={active} />
                  <button className="plain" onClick={() => setSelectedStation("")}>
                    Show all
                  </button>
                </div>
              )}
              {live && <StationDetailsForm admin />}
              {!visible.length && (!live || live.data.relief.status === "ready") && (
                <p>{stale ? "No stale checks." : "No stations available."}</p>
              )}
              {visible.length > 0 && (
                <RecordTable label="Station checks" columns={["Station", "Availability", "Last check"]}>
                  {(active ? [active] : visible).map((camp) => (
                    <tr key={camp.id}>
                      <td>
                        <h3>
                          <button
                            className="plain"
                            aria-pressed={active?.id === camp.id}
                            onClick={() => {
                              setSelectedStation(camp.id);
                              dashboard.current?.scrollIntoView({ block: "start" });
                            }}
                          >
                            {camp.name}
                          </button>
                        </h3>
                        <small>{camp.area}</small>
                        {live && camp.record && <StationDetailsForm station={camp.record} admin />}
                      </td>
                      <td>
                        <Availability camp={camp} />
                        <small>
                          Water {resourceLabel(camp.water)} · Shade {resourceLabel(camp.shade)}
                        </small>
                      </td>
                      <td>{checkLabel(camp)}</td>
                    </tr>
                  ))}
                </RecordTable>
              )}
            </section>
          )}
        </div>
      </div>{" "}
    </>
  );
}

function Roster({ id }: { id: string }) {
  const mutation = useMutation();
  const [members, setMembers] = useState<readonly CleanupParticipant[]>();
  async function load() {
    await mutation.run(
      async () => {
        const result = await getCleanupRoster(id);
        if (result.ok) setMembers(result.data);
        return result;
      },
      async () => {},
      "Roster loaded.",
    );
  }
  return (
    <div className="stack roster">
      <button className="plain" disabled={mutation.pending} onClick={load}>
        {members ? "Refresh roster" : "View roster"}
      </button>
      {mutation.message?.error && <DataNotice error>{mutation.message.text}</DataNotice>}
      {members &&
        (members.length ? (
          <ul>
            {members.map((member) => (
              <li key={member.userId}>
                {member.userId} · {member.state}
              </li>
            ))}
          </ul>
        ) : (
          <p>No registrations.</p>
        ))}
    </div>
  );
}
