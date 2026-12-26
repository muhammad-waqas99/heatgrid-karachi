"use client";
import { CivicQueue, CaseButton, useCivic, Phase } from "./Civic";
import { notify } from "./Feedback";
import { CityExport } from "./CityExport";
import { ActivityTrend, Attention } from "./OperationsInsights";
import { waterStatus, staleMinutes } from "@/lib/engine/stations";
import { AnimatedDisclosure } from "./Disclosure";
import { CustomSelect } from "./CustomSelect";

import { createCleanup, reviewReport } from "@/lib/city";

import { stationStatuses } from "@/lib/types";
import { useActionId, useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";
import { StockPanel } from "./StockPanel";
import { Forecast } from "./Forecast";
import { CleanupChecklist } from "./CleanupChecklist";
import { CoveragePanel } from "./CoveragePanel";
import { StationDetailsForm, OperatorAssignments, PartnerDirectory } from "./StationAdministration";
import { ReliefRequestQueue } from "./CitizenTools";
import { Analytics, Resources } from "./Charts";
import {
  CalendarDays,
  ClipboardList,
  LayoutGrid,
  Tent,
  MapPinned,
  Boxes,
  Users,
  Handshake,
  Inbox,
  Droplet,
  Clock3,
} from "lucide-react";
import { SearchBox, ConfirmAction } from "./Controls";
import { Metric, StationChart, RecordTable } from "./Dashboard";
import { MapLoader } from "./MapLoader";
import { Glide, useEntrance } from "./Motion";
import { useRef, useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { usePreview } from "./demo/Preview";
import { available, checkLabel, stamp, titleCase, type Cleanup, type Report } from "./demo/fixtures";
import { Availability, resourceLabel } from "./Shared";
import { ScreenHeading } from "./ScreenHeading";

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

function CivicDirectory({ reports, events }: { reports?: Report[]; events?: Cleanup[] }) {
  const { data } = useCivic();
  const rows = reports ?? events ?? [];
  if (!rows.length) return null;
  return (
    <div className="civic-directory">
      <table aria-label={reports ? "Report review" : "Cleanup coordination"}>
        <thead>
          <tr>
            <th>{reports ? "Report" : "Event"}</th>
            <th>{reports ? "Reporter" : "Organizer"}</th>
            <th>{reports ? "Severity" : "Joined"}</th>
            <th>Review</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => {
            const job = data.jobs?.find((j) => (reports ? j.report === item.id : j.event === item.id));
            return (
              <tr key={item.id}>
                <td>
                  <Link className="text-link" href={(reports ? "/reports/" : "/cleanups/") + item.id}>
                    {item.name}
                  </Link>
                  <small>
                    {(reports ? job?.place : null) ?? item.area} ·{" "}
                    {stamp("created" in item ? item.created : item.start)}
                    {item.isDemo ? " · Demo" : ""}
                  </small>
                </td>
                <td>{reports ? (job?.reporter ?? "Citizen") : (job?.organizer ?? "City operations")}</td>
                <td>
                  {"severity" in item ? (
                    <strong data-level={item.severity}>{item.severity}</strong>
                  ) : (
                    <>
                      {item.count} / {item.capacity}
                      <progress aria-label="Registrations" value={item.count} max={item.capacity} />
                    </>
                  )}
                </td>
                <td>
                  {job ? <CaseButton id={item.id} event={!!events} /> : item.status}
                  {events && (
                    <AnimatedDisclosure label="Crew checklist">
                      <CleanupChecklist eventId={item.id} admin active={item.status === "Scheduled"} />
                    </AnimatedDisclosure>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
      {live ? (
        <CivicDirectory reports={reports} />
      ) : (
        reports.map((item) => (
          <article key={item.id} className="entry">
            <small>
              <Phase id={item.id} fallback={item.status} /> · {item.severity} severity · {stamp(item.created)}
              {item.isDemo && " · Demo report"}
            </small>
            <h3>
              <Link href={"/reports/" + item.id}>
                {item.name} · {item.area}
              </Link>
            </h3>
            <AnimatedDisclosure label="Report details" title={item.name}>
              <p>{item.description}</p>
              <small>
                {item.area} · <Phase id={item.id} fallback={item.status} /> · {stamp(item.updated)}
              </small>
              <Link className="btn outline" href={"/reports/" + item.id}>
                Open full report
              </Link>
            </AnimatedDisclosure>

            {!live && item.status === "Pending" && (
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
            {!live && item.status === "Verified" && <Schedule report={item} />}
          </article>
        ))
      )}
    </section>
  );
}

function ManageEvents({ events }: { events: Cleanup[] }) {
  const { setEvents, setIssues, live } = usePreview();
  const mutation = useMutation();
  async function cancel(event: Cleanup) {
    if (live) return;
    setEvents((previous) => previous.map((e) => (e.id === event.id ? { ...e, status: "Cancelled" } : e)));
    setIssues((previous) => previous.map((r) => (r.id === event.report ? { ...r, status: "Verified" } : r)));
  }
  return (
    <section className="stack">
      <CivicQueue view="Admin" />
      <h2>Cleanup coordination</h2>
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
      {!events.length && (!live || live.data.publicLayers.status === "ready") && (
        <p>No matching cleanup events.</p>
      )}
      {live ? (
        <CivicDirectory events={events} />
      ) : (
        events.map((event) => (
          <article key={event.id} className="entry">
            <h3>
              <Link href={"/cleanups/" + event.id}>{event.name}</Link>
            </h3>
            <progress aria-label="Registrations" value={event.count} max={event.capacity || 1} />
            <p>
              {event.status} · {stamp(event.start)} · {event.count} of {event.capacity} joined
            </p>
            {!live && event.status === "Scheduled" && (
              <ConfirmAction
                label="Cancel event"
                name={event.name}
                busy={mutation.pending}
                accept={() => cancel(event)}
              />
            )}
            {event.summary && <p>{event.summary}</p>}
          </article>
        ))
      )}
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
  const { data: civic } = useCivic();
  const phase = (id: string, state: string) => civic.jobs?.find((j) => j.id === id)?.phase ?? state;
  const reviews = issues
    .filter(
      (i) =>
        (!live || i.version !== undefined) &&
        (!filter || filter === phase(i.id, i.status) || (filter === "Pending" && i.status === "Pending")) &&
        (!days || Date.parse(i.created) >= clock - days * 86400000) &&
        (i.name + " " + (civic.jobs?.find((j) => j.id === i.id)?.place ?? i.area) + " " + i.description)
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    )
    .sort((a, b) => (Date.parse(b.created) - Date.parse(a.created)) * (order === "Newest" ? 1 : -1));
  const [tab, setTab] = useState("Overview");
  const [eventTerm, findEvent] = useState("");
  const [eventOrder, orderEvents] = useState("Soonest");
  const filteredEvents = events
    .filter((e) =>
      (e.name + " " + e.area + " " + e.status).toLowerCase().includes(eventTerm.toLowerCase().trim()),
    )
    .sort((a, b) => (Date.parse(a.start) - Date.parse(b.start)) * (eventOrder === "Soonest" ? 1 : -1));
  const [stale, setStale] = useState(false);
  const [selectedStation, setSelectedStation] = useState("");
  const dashboard = useRef<HTMLDivElement>(null);
  useEntrance(dashboard, tab, ".plot,.entry");
  useEffect(() => {
    const active = dashboard.current?.parentElement?.querySelector<HTMLElement>(
      ".ops-tabs button[aria-pressed=true]",
    );
    const rail = active?.parentElement;
    if (rail && active && rail.scrollWidth > rail.clientWidth) {
      rail.scrollTo({
        left: active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }, [tab]);
  const pending = issues.filter(
    (item) => (!live || item.version !== undefined) && item.status === "Pending",
  ).length;
  const scheduled = events.filter((event) => event.status === "Scheduled").length;
  const open = camps.filter((camp) => camp.open).length;
  const stationsReady = !live || Boolean(live.data.relief.data);
  const reportsReady = !live || Boolean(live.admin.data);
  const eventsReady = !live || Boolean(live.data.publicLayers.data);
  const hasSnapshot =
    stationsReady &&
    reportsReady &&
    eventsReady &&
    !live?.admin.error &&
    !live?.data.relief.error &&
    !live?.data.publicLayers.error;
  const showAnalytics =
    (tab === "Stations" && stationsReady) ||
    (tab === "Reports" && reportsReady) ||
    (tab === "Cleanups" && eventsReady);
  function openStation(id: string) {
    setQuery("");
    setArea("");
    setState("");
    setStale(false);
    setSelectedStation(id);
    setTab("Stations");
  }
  const tabIcons: Record<string, typeof Tent> = {
    Overview: LayoutGrid,
    Stations: Tent,
    Reports: ClipboardList,
    Cleanups: CalendarDays,
    Coverage: MapPinned,
    Stock: Boxes,
    Operators: Users,
    Partners: Handshake,
    Requests: Inbox,
  };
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
    <div className="city-ops">
      <div className="row between wrap workspace-title">
        <div>
          <ScreenHeading section="Admin" title="City operations" />
          <small>
            Karachi · {live ? "Database snapshot" : "Demo workspace"} ·{" "}
            {new Date(clock).toLocaleTimeString("en-GB", {
              timeZone: "Asia/Karachi",
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            PKT
          </small>
        </div>
        <div className="row wrap">
          {live && (
            <button className="plain" onClick={() => void live.refresh()}>
              Refresh
            </button>
          )}
          {hasSnapshot && <CityExport />}
        </div>
      </div>
      <div className="metrics">
        <Metric
          animated
          icon={Droplet}
          label="Open stations"
          tone="blue"
          value={stationsReady ? open : undefined}
          detail={camps.filter((c) => waterStatus(c) === "Available").length + " with confirmed water"}
        />
        <Metric
          animated
          icon={Clock3}
          label="Stale checks"
          tone="rust"
          value={
            stationsReady
              ? camps.filter((camp) => camp.age !== null && camp.age >= staleMinutes).length
              : undefined
          }
          detail={staleMinutes + "+ minutes old"}
        />
        <Metric
          animated
          icon={ClipboardList}
          label="Pending reports"
          tone="teal"
          value={reportsReady ? pending : undefined}
          detail="Awaiting review"
        />
        <Metric
          animated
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
          "Operators",
          ...(live ? ["Requests", "Partners"] : []),
        ].map((name) => {
          const Icon = tabIcons[name];
          return (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              <Icon size={16} />
              {name}
            </button>
          );
        })}
      </Glide>
      {tab === "Reports" && (
        <div className="toolstrip">
          <SearchBox label="Search reports" value={term} onChange={setTerm} />
          <label className="field status-filter">
            Review status
            <CustomSelect value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All statuses</option>
              {live && !!civic.jobs?.length && <option value="Pending">All pending stages</option>}
              {[...new Set(issues.map((i) => phase(i.id, i.status)))].map((v) => (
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
      {tab === "Overview" && <CivicQueue view="Overview" />}
      {tab === "Overview" && (
        <section className="ops-overview">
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
          </div>
          <div className="panel stack ops-recent">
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
                      {phase(i.id, i.status)} · {stamp(i.updated)}
                    </small>
                  </Link>
                ))
            ) : (
              <DataNotice>Reports unavailable</DataNotice>
            )}
            {reportsReady && !issues.length && <p>No recent reports.</p>}
          </div>
          <div className="stack ops-side">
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
              </>
            )}
          </div>
          {stationsReady && <Attention station={openStation} stock={() => setTab("Stock")} />}
          {reportsReady && <ActivityTrend />}
          {stationsReady && <Resources camps={camps} />}
          {reportsReady && (
            <div className="report-overview">
              <Analytics tab="Reports" />
            </div>
          )}
        </section>
      )}
      {tab === "Cleanups" && (
        <div className="toolstrip">
          <SearchBox label="Search cleanups" value={eventTerm} onChange={findEvent} />
          <label className="field">
            Start date
            <CustomSelect value={eventOrder} onChange={(e) => orderEvents(e.target.value)}>
              <option>Soonest</option>
              <option>Latest</option>
            </CustomSelect>
          </label>
        </div>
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
              <Analytics tab={tab} reports={reviews} stations={visible} cleanups={filteredEvents} />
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
          {tab === "Cleanups" && eventsReady && <ManageEvents events={filteredEvents} />}
          {tab === "Coverage" && <CoveragePanel />}
          {tab === "Stock" && (live ? <StockPanel /> : <DemoSupplies />)}
          {tab === "Requests" && <ReliefRequestQueue />}
          {tab === "Operators" && (live ? <OperatorAssignments /> : <DemoAssignment />)}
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
                        <AnimatedDisclosure label="Site details" title={camp.name}>
                          <p>
                            {(camp.record ?? camp.previewRecord)?.address} · {camp.hours}
                          </p>
                          <small>
                            {camp.point.join(", ")} · {checkLabel(camp)}
                          </small>
                          <p>
                            {waterStatus(camp)} · Shade {resourceLabel(camp.shade)} · ORS{" "}
                            {resourceLabel((camp.record ?? camp.previewRecord)?.ors ?? null)} · First aid{" "}
                            {resourceLabel((camp.record ?? camp.previewRecord)?.aid ?? null)}
                          </p>
                        </AnimatedDisclosure>
                        {!live && camp.previewRecord && <StationDetailsForm station={camp.previewRecord} />}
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
      </div>
    </div>
  );
}

function DemoAssignment() {
  const { camps, assignedId, setDemoAssignment } = usePreview();
  const [selected, choose] = useState(assignedId ?? "");
  return (
    <section className="stack">
      <h2>Operator assignments</h2>
      <div className="entry">
        <strong>Demo operator</strong>
        <p>{camps.find((c) => c.id === assignedId)?.name ?? "Unassigned"}</p>
      </div>
      <label className="field">
        Assign demo operator
        <CustomSelect value={selected} onChange={(e) => choose(e.target.value)}>
          {camps.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </CustomSelect>
      </label>
      <button
        className="btn"
        disabled={selected === assignedId}
        onClick={() => {
          setDemoAssignment?.(selected);
          notify("Demo assignment updated.", "success");
        }}
      >
        Save demo assignment
      </button>
      <small>Only this preview is affected. Changes reset on refresh or role switch.</small>
    </section>
  );
}

function DemoSupplies() {
  const { camps } = usePreview();
  const [term, search] = useState("");
  const matches = camps.filter((c) =>
    (c.name + " " + c.area).toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <section className="stack">
      <div className="row between wrap">
        <h2>Supply checks</h2>
        <SearchBox label="Search supplies by station" value={term} onChange={search} />
      </div>
      <small>
        Sample facility checks only. Stock quantities, consumption and restocks require a connected
        administrator account.
      </small>
      <RecordTable label="Supply checks" columns={["Station", "Water", "ORS packets", "Last check"]}>
        {matches.map((c) => (
          <tr key={c.id}>
            <td>
              <strong>{c.name}</strong>
              <small>{c.area}</small>
            </td>
            <td>{waterStatus(c)}</td>
            <td>{resourceLabel(c.previewRecord?.ors ?? null)}</td>
            <td>{checkLabel(c)}</td>
          </tr>
        ))}
      </RecordTable>
      {!matches.length && <p>No matching stations.</p>}
    </section>
  );
}
