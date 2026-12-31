"use client";
import { CommunityReports, CivicQueue, CivicReport, Phase, EventContext, Propose, useCivic } from "./Civic";
import { AnimatedDisclosure } from "./Disclosure";
import { CustomSelect } from "./CustomSelect";

import { setParticipation } from "@/lib/city";
import { getCleanupRelief } from "@/lib/engine/cleanupRelief";
import { useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";
import { SearchBox } from "./Controls";
import { WeatherCard } from "./WeatherCard";
import { Capacity, Analytics, CitizenCharts } from "./Charts";
import Link from "next/link";
import { Glide, useEntrance } from "./Motion";
import { Handoff, Tally } from "./OverviewControls";
import { Droplets, Route, Flag, Users, ChevronDown, ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { useRef, useEffect, useState } from "react";
import { usePreview, type LiveWorkspace } from "./demo/Preview";
import {
  available,
  checkLabel,
  distance,
  metres,
  stamp,
  type Cleanup,
  type Point,
  type Station,
} from "./demo/fixtures";
import { ScreenHeading } from "./ScreenHeading";
import { MapLoader } from "./MapLoader";
import { Locate, Weather } from "./Shared";
import { CitizenTools } from "./CitizenTools";
import { Forecast } from "./Forecast";
import { CleanupChecklist } from "./CleanupChecklist";
import { ReportPhotos } from "./ReportPhotos";
import { EvidencePanel } from "./EvidencePanel";

function getNearbyCamps(event: Cleanup, camps: Station[], clock: number, live?: LiveWorkspace) {
  if (live) {
    const { relief, sync } = live.data;
    const [lat, lng] = event.point;
    const lastSyncedAt = sync.connection === "offline" ? null : sync.lastSyncedAt;
    return getCleanupRelief(relief.data?.stations ?? [], { lat, lng }, lastSyncedAt, clock).flatMap(
      ({ station, distanceM }) => {
        const camp = camps.find(({ id }) => id === station.id);
        return camp ? [{ camp, offset: distanceM }] : [];
      },
    );
  }

  return camps
    .filter(available)
    .map((camp) => ({ camp, offset: distance(camp.point, event.point) }))
    .filter(({ offset }) => offset <= 1000)
    .sort((a, b) => a.offset - b.offset || a.camp.id.localeCompare(b.camp.id))
    .slice(0, 3);
}

function EventRow({ event }: { event: Cleanup }) {
  return (
    <Link href={"/cleanups/" + event.id} className="entry event-tile">
      <span className="event-date" aria-hidden="true">
        <strong>
          {new Date(event.start).toLocaleDateString("en-GB", { day: "2-digit", timeZone: "Asia/Karachi" })}
        </strong>
        {new Date(event.start).toLocaleDateString("en-GB", { month: "short", timeZone: "Asia/Karachi" })}
      </span>
      <small className="row">
        <CalendarDays size={17} />
        {stamp(event.start)}
      </small>
      <h3>{event.name}</h3>
      <p className="row">
        <MapPin size={17} />
        {event.area}
      </p>
      <p>
        {event.status}
        {event.isDemo && " · Demo event"} ·{" "}
        {event.status === "Scheduled"
          ? event.capacity - event.count + " places left"
          : event.count + " registered"}
      </p>
    </Link>
  );
}

function Registration({ event }: { event: Cleanup }) {
  const { setEvents, workspace, setWorkspace, clock, live } = usePreview(),
    id = event.id;
  const mutation = useMutation();
  const civic = useCivic();
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 10000);
    return () => clearInterval(timer);
  }, []);

  const open = now && event.status === "Scheduled" && Date.parse(event.start) > now;
  async function toggle() {
    if (workspace !== "Citizen" || !event) return;
    if (live) {
      await mutation.run(
        async () => {
          const result = await setParticipation({ eventId: id, action: event.joined ? "leave" : "join" });
          const session = live.auth.session;
          if (
            result.ok &&
            !event.joined &&
            session.status === "authenticated" &&
            Date.parse(event.start) - clock <= 86400000
          ) {
            try {
              sessionStorage.setItem(
                "cleanup-reminder:" + session.profile.userId + ":" + event.id + ":" + event.start,
                "1",
              );
            } catch {
              /* Storage may be disabled. */
            }
          }
          return result;
        },
        async () => {
          await Promise.all([live.refresh(), civic.refresh()]);
        },
        event.joined ? "You withdrew from this cleanup." : "Place reserved · " + stamp(event.start),
      );
      return;
    }
    setEvents((previous) =>
      previous.map((item) => {
        if (
          item.id !== id ||
          item.status !== "Scheduled" ||
          Date.parse(item.start) <= Date.now() ||
          (!item.joined && item.count >= item.capacity)
        )
          return item;
        return { ...item, joined: !item.joined, count: item.count + (item.joined ? -1 : 1) };
      }),
    );
  }

  return (
    <>
      {open &&
        (workspace === "Citizen" ? (
          event.joined || event.count < event.capacity ? (
            event.joined ? (
              <Withdraw
                key={id}
                disabled={mutation.pending || (!!live && live.data.ownActivity?.status !== "ready")}
                submit={toggle}
              />
            ) : (
              <button
                className="btn"
                onClick={toggle}
                disabled={mutation.pending || (!!live && live.data.ownActivity?.status !== "ready")}
              >
                {event.joined ? "Withdraw from cleanup" : "Join cleanup"}
              </button>
            )
          ) : (
            <p>Event full</p>
          )
        ) : live ? (
          live.auth.session.status === "guest" ? (
            <Link className="btn" href={"/login?next=" + encodeURIComponent("/cleanups/" + id)}>
              Sign in to join
            </Link>
          ) : (
            <small>Cleanup registration is available to citizen accounts.</small>
          )
        ) : (
          <button className="btn" onClick={() => setWorkspace("Citizen")}>
            Open citizen preview to join
          </button>
        ))}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </>
  );
}

export function EventList() {
  const { events, camps, clock, live } = usePreview();
  const [tab, setTab] = useState("Upcoming"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState(""),
    [origin, setOrigin] = useState<Point>(),
    [expanded, setExpanded] = useState(false);
  const board = useRef<HTMLDivElement>(null),
    map = useRef<HTMLDivElement>(null);
  const upcoming = events.filter((e) => e.status === "Scheduled" && Date.parse(e.start) > clock);
  const filtered = events
    .filter(
      (e) =>
        tab === "All" ||
        (tab === "Upcoming"
          ? upcoming.includes(e)
          : tab === "Ongoing"
            ? e.status === "Scheduled" && Date.parse(e.start) <= clock
            : e.status === "Completed"),
    )
    .filter((e) => (e.name + " " + e.area).toLowerCase().includes(query.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(b.status === "Scheduled") - Number(a.status === "Scheduled") ||
        (origin ? distance(origin, a.point) - distance(origin, b.point) : 0) ||
        (tab === "Completed" ? -1 : 1) * (Date.parse(a.start) - Date.parse(b.start)),
    );
  const event = filtered.find((e) => e.id === selected) ?? filtered[0];
  const loading = live?.data.publicLayers.status === "loading" && !events.length;
  useEntrance(board, tab, ".event-tile");
  useEntrance(board, event?.id ?? "none", ".cleanup-detail");
  function select(id: string, marker = false) {
    setSelected(id);
    setExpanded(true);
    if (marker) {
      const el = board.current?.querySelector<HTMLElement>('[data-event="' + CSS.escape(id) + '"]');
      if (el && matchMedia("(min-width:761px)").matches)
        el.parentElement?.scrollTo({
          top: el.offsetTop,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
    } else if (matchMedia("(max-width:760px)").matches)
      map.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
  }
  return (
    <div className="cleanup-hub">
      <div className="row between wrap">
        <h1>Community cleanups</h1>
        <CommunityReports />
        <Propose />
        <Link className="btn" href="/reports/new">
          Report an issue <ArrowUpRight size={16} />
        </Link>
      </div>
      <Handoff loading={loading} kind="stations">
        <div className="cleanup-stats">
          {[
            { label: "Upcoming", n: upcoming.length, Icon: CalendarDays },
            {
              label: "Open spots",
              n: upcoming
                .filter((e) => Date.parse(e.start) > clock)
                .reduce((n, e) => n + Math.max(0, e.capacity - e.count), 0),
              Icon: Users,
            },
            { label: "Completed", n: events.filter((e) => e.status === "Completed").length, Icon: MapPin },
          ].map(({ label, n, Icon }) => (
            <div className="panel" key={label}>
              <Icon size={20} />
              <strong>
                <Tally value={n} />
              </strong>
              <small>{label}</small>
            </div>
          ))}
        </div>
      </Handoff>
      {live?.data.publicLayers.error && (
        <DataNotice error retry={() => void live.refresh()}>
          {live.data.publicLayers.error.message}
        </DataNotice>
      )}
      <div className="cleanup-board" ref={board}>
        <section className="panel event-browser">
          <SearchBox
            label="Search cleanups by area or name"
            value={query}
            onChange={(q) => {
              setQuery(q);
              setSelected("");
              setExpanded(false);
            }}
          />
          <Glide selected={tab}>
            {["Upcoming", "Ongoing", "Completed", "All"].map((value) => (
              <button
                key={value}
                aria-pressed={tab === value}
                onClick={() => {
                  setTab(value);
                  setSelected("");
                  setExpanded(false);
                }}
              >
                {value}
              </button>
            ))}
          </Glide>
          <div className="row between wrap">
            <small role="status">
              {filtered.length} {filtered.length === 1 ? "event" : "events"}
            </small>
            {origin ? (
              <button className="plain" onClick={() => setOrigin(undefined)}>
                Clear nearest sort
              </button>
            ) : (
              <Locate onPoint={setOrigin} />
            )}
          </div>
          <div className="event-scroll">
            <Handoff loading={loading} kind="stations">
              {!filtered.length && (
                <p role="status">
                  {query ? "No matching cleanups." : "No " + tab.toLowerCase() + " events to display."}
                </p>
              )}
              {filtered.map((e) => (
                <button
                  key={e.id}
                  className="event-tile"
                  aria-pressed={event?.id === e.id}
                  data-event={e.id}
                  onClick={() => select(e.id)}
                >
                  <span className="event-date" aria-hidden>
                    <strong>
                      {new Date(e.start).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        timeZone: "Asia/Karachi",
                      })}
                    </strong>
                    {new Date(e.start).toLocaleDateString("en-GB", {
                      month: "short",
                      timeZone: "Asia/Karachi",
                    })}
                  </span>
                  <span className="cleanup-status">
                    {e.status}
                    {e.isDemo ? " · Demo" : ""}
                  </span>
                  <strong>{e.name}</strong>
                  <small>{stamp(e.start)}</small>
                  <small>
                    {e.area}
                    {origin && " · " + metres(distance(origin, e.point)) + " away"}
                  </small>
                  <span className="row">
                    <Users size={14} />
                    {e.count} / {e.capacity} joined
                    {e.status === "Scheduled" && " · " + Math.max(0, e.capacity - e.count) + " left"}
                  </span>
                  {e.capacity > 0 && (
                    <progress max={e.capacity} value={e.count} aria-label="Volunteer places filled" />
                  )}
                  <small>
                    {getNearbyCamps(e, camps, clock, live).length
                      ? "Relief within 1 km"
                      : "No confirmed nearby point"}
                  </small>
                </button>
              ))}
            </Handoff>
          </div>
          <small className="organize">
            {live
              ? "Propose a cleanup for city review or join a published event."
              : "To organize a cleanup, report a waste hotspot for review."}
          </small>
        </section>
        <section className="panel event-context" ref={map}>
          <div className="event-map">
            <MapLoader
              citywide
              fitEvents
              items={filtered.map((e) => ({ ...e, layer: "Cleanups" as const, detail: e.status }))}
              focus={event?.point}
              selected={event?.id}
              onSelect={(id) => select(id, true)}
            />
          </div>
          {event && (
            <div className="cleanup-detail" data-open={expanded}>
              <button
                className="sheet-handle"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                Event details <ChevronDown size={18} />
              </button>
              <div className="row between wrap">
                <h2>{event.name}</h2>
                <span className="cleanup-status">{event.status}</span>
              </div>
              <small>
                {event.area} · {stamp(event.start)} – {stamp(event.end)}
              </small>
              <div className="sheet-body">
                <p>{event.summary}</p>
                <div className="row">
                  <Users size={16} />
                  {event.count} of {event.capacity} joined
                </div>
                <div className="row wrap">
                  <Registration event={event} key={event.id} />
                  <Link className="plain row" href={"/cleanups/" + event.id}>
                    Full details <ArrowUpRight size={15} />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="cleanup-extras">
        <Weather />
        <AnimatedDisclosure className="panel" label="Participation overview">
          <Analytics tab="Cleanups" cleanups={filtered} />
        </AnimatedDisclosure>
      </div>
    </div>
  );
}

function Missing({ title }: { title: string }) {
  return (
    <>
      <ScreenHeading title={title} section="Unavailable" />
      <p>This record is private or unavailable for this account.</p>
      <Link href="/" className="plain">
        Return to city map
      </Link>
    </>
  );
}

export function ReportDetails({ id }: { id: string }) {
  const { issues, events, workspace, live } = usePreview();
  const report = issues.find((item) => item.id === id);
  const job = useCivic().data.jobs?.find((j) => j.id === id);
  const event = events.find(
    (item) => item.report === id && (job ? item.id === job.event : item.status !== "Cancelled"),
  );
  const privateView = Boolean(
    report &&
    (live ? report.version !== undefined : workspace === "Admin" || (workspace === "Citizen" && report.own)),
  );
  if (
    !report &&
    live &&
    (live.auth.session.status === "loading" ||
      live.data.publicLayers.status === "loading" ||
      live.data.ownActivity?.status === "loading" ||
      (workspace === "Admin" && live.admin.status === "loading"))
  )
    return <DataNotice loading>Loading report…</DataNotice>;
  if (!report || (!privateView && ["Pending", "Rejected"].includes(report.status)))
    return <Missing title="Report unavailable" />;
  return (
    <>
      <ScreenHeading title={report.name} section="Clean City" />
      <div className="split context-view">
        <div className="stack">
          <h2>{job?.place ?? report.area}</h2>
          <p>
            <Phase id={id} fallback={report.status} /> · {report.severity} severity
            {job?.reporter ? " · " + job.reporter : ", reported by citizen"}
            {report.isDemo && " · Demo report"}
          </p>
          <div className="pin-readout">
            <strong>{privateView ? "Private pin" : "Approximate public pin"}</strong>
            <div>{report.point.map((value) => value.toFixed(privateView ? 6 : 3)).join(", ")}</div>
          </div>
          {privateView && <p>{report.description}</p>}
          {workspace === "Admin" && live?.admin.error && (
            <DataNotice error retry={() => void live.refresh()}>
              {live.admin.error.message}
            </DataNotice>
          )}
          {privateView && live?.auth.session.status === "authenticated" && (
            <div className="stack" key={live.auth.session.profile.userId + id}>
              <CivicReport id={id} />
              <EvidencePanel
                reportId={id}
                canUploadBefore={
                  workspace === "Citizen" &&
                  Boolean(report.own) &&
                  ["Pending", "Verified", "Scheduled"].includes(report.status)
                }
              />
            </div>
          )}
          {!live && privateView && <ReportPhotos reportId={id} preview />}
          {(!live || !privateView) && (
            <ol className="timeline">
              <li>
                Reported <time dateTime={report.created}>{stamp(report.created)}</time>
              </li>
              <li>
                Last update <time dateTime={report.updated}>{stamp(report.updated)}</time>
              </li>
            </ol>
          )}
          {event && <EventRow event={event} />}
          {workspace === "Citizen" && (
            <Link className="text-link" href="/my-activity">
              My activity
            </Link>
          )}
        </div>
        <MapLoader items={[{ ...report, layer: "Waste" }]} focus={report.point} />
      </div>
    </>
  );
}

function Withdraw({ disabled, submit }: { disabled: boolean; submit: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busy = useRef(false);
  const [holding, setHolding] = useState(false);
  const current = useRef(submit);
  function cancel() {
    clearTimeout(timer.current);
    setHolding(false);
  }
  useEffect(() => {
    current.current = submit;
  }, [submit]);
  useEffect(() => {
    if (disabled) clearTimeout(timer.current);
    window.addEventListener("blur", cancel);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("blur", cancel);
    };
  }, [disabled]);
  async function confirm() {
    cancel();
    if (disabled || busy.current) return;
    busy.current = true;
    dialog.current?.close();
    try {
      await current.current();
    } finally {
      busy.current = false;
    }
  }
  return (
    <div className="row wrap">
      <button disabled={disabled} className="btn" onClick={() => dialog.current?.showModal()}>
        Withdraw from cleanup
      </button>
      <button
        className="btn outline hold"
        data-hold={holding}
        disabled={disabled}
        onPointerDown={(e) => {
          if (e.button === 0 && e.isPrimary) {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.releasePointerCapture(e.pointerId);
            setHolding(true);
            timer.current = setTimeout(confirm, 900);
          }
        }}
        onPointerLeave={cancel}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onBlur={cancel}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancel();
        }}
        onClick={(e) => {
          if (!e.detail) dialog.current?.showModal();
        }}
      >
        Hold to withdraw
      </button>
      <dialog ref={dialog} aria-label="Confirm withdrawal">
        <h2>Release your place?</h2>
        <p>Another volunteer can take this spot.</p>
        <div className="row wrap">
          <button className="btn outline" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button className="btn" disabled={disabled} onClick={confirm}>
            Confirm withdrawal
          </button>
        </div>
      </dialog>
    </div>
  );
}

export function EventDetails({ id }: { id: string }) {
  const { events, camps, clock, workspace, live } = usePreview();
  const event = events.find((item) => item.id === id);
  if (!event && live?.data.publicLayers.status === "loading")
    return <DataNotice loading>Loading cleanup…</DataNotice>;
  if (!event) return <Missing title="Cleanup unavailable" />;
  const nearby = getNearbyCamps(event, camps, clock, live);
  return (
    <>
      <ScreenHeading section="Community Action" title={event.name} />
      <div className="split context-view">
        <div className="stack">
          <h2>{event.area}</h2>
          <p>
            {stamp(event.start)}
            <br />
            Until {stamp(event.end)}
          </p>
          <p aria-live="polite">
            {event.status} · {event.count} of {event.capacity} joined
            {event.isDemo && " · Demo event"}
          </p>
          <Capacity event={event} />
          {event.summary && <p>{event.summary}</p>}
          <Registration key={event.id} event={event} />
          <EventContext event={event} />
          {event.report && (
            <Link className="text-link" href={"/reports/" + event.report}>
              View linked report
            </Link>
          )}
          {live && workspace === "Citizen" && event.joined && (
            <CleanupChecklist eventId={id} active={event.status === "Scheduled"} />
          )}
          <Weather />
          {event.status === "Scheduled" && <Forecast startsAt={event.start} />}
          <small>Check local conditions before setting out.</small>
        </div>
        <section className="stack">
          <MapLoader
            focus={event.point}
            items={[
              { ...event, layer: "Cleanups" },
              ...nearby.map(({ camp }) => ({
                ...camp,
                layer: camp.water ? ("Water" as const) : ("Shade" as const),
              })),
            ]}
          />
          <h2>Water and shade within 1 km</h2>
          {!nearby.length && <p>No confirmed nearby point</p>}
          {nearby.map(({ camp, offset }) => (
            <div className="entry" key={camp.id}>
              <h3>{camp.name}</h3>
              <p>
                {[camp.water && "Water", camp.shade && "Shade"].filter(Boolean).join(" and ")} ·{" "}
                {metres(offset)} straight-line
              </p>
              <small>
                {checkLabel(camp)}
                {(!live || camp.record?.isDemo) && " · Demo station"}
              </small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export function Activity() {
  const { issues, events, live } = usePreview();
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const { data: civic } = useCivic();
  const phase = (id: string, status: string) => civic.jobs?.find((j) => j.id === id)?.phase ?? status;
  const own = issues.filter((item) => item.own);
  const reports = own
    .filter(
      (item) =>
        (!filter || phase(item.id, item.status) === filter) &&
        (item.name + " " + (civic.jobs?.find((j) => j.id === item.id)?.place ?? item.area))
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
  const joined = events.filter((item) => item.joined);
  const withdrawals =
    live?.data.ownActivity?.data?.memberships.filter((item) => item.state === "withdrawn") ?? [];
  return (
    <>
      <ScreenHeading section="Citizen" title="My activity" />
      <div className="citizen-hub">
        <section className="panel activity-intro">
          <h2>Your contributions</h2>
          <div className="activity-stats">
            {[
              ["Total reports", own.length],
              ["Pending reports", own.filter((r) => r.status === "Pending").length],
              ["Resolved reports", own.filter((r) => r.status === "Resolved").length],
              ["Cleanup registrations", joined.length],
            ].map(([label, n]) => (
              <div key={label}>
                <strong>{live && !live.data.ownActivity?.data ? "—" : <Tally value={Number(n)} />}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="activity-shortcuts">
            {(
              [
                ["/", "Find water", Droplets],
                ["/trip", "Plan trip", Route],
                ["/reports/new", "Report issue", Flag],
                ["/cleanups", "Find cleanup", CalendarDays],
              ] as const
            ).map(([href, label, Icon]) => (
              <Link key={href} href={href}>
                <Icon size={18} />
                {label}
              </Link>
            ))}
          </div>
        </section>
        <WeatherCard />
      </div>
      <CivicQueue view="Citizen" />
      <div className="toolstrip">
        <SearchBox label="Search my reports" value={search} onChange={setSearch} />
        <label className="field status-filter">
          Report status
          <CustomSelect value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {[...new Set(own.map((i) => phase(i.id, i.status)))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </CustomSelect>
        </label>
        <button
          className="plain"
          onClick={() => {
            setSearch("");
            setFilter("");
          }}
        >
          Reset filters
        </button>
      </div>
      {(!live || live.data.ownActivity?.data) && (
        <div className="activity-metrics">
          <CitizenCharts reports={reports} joined={joined} />
        </div>
      )}
      <div className="split activity-queues">
        <section className="stack">
          <div className="row between wrap">
            <h2>My reports</h2>
            <CommunityReports />
            <Link className="btn" href="/reports/new">
              New report
            </Link>
          </div>
          {!reports.length && (!live || live.data.ownActivity?.status === "ready") && (
            <p>{own.length ? "No matching reports." : "Your submitted reports will appear here."}</p>
          )}
          {reports.map((item) => (
            <article key={item.id} className="history-item">
              <Link className="entry" href={"/reports/" + item.id}>
                <h3>{item.name}</h3>
                <div className="row between wrap">
                  {civic.jobs?.find((j) => j.id === item.id)?.place ?? item.area}
                  <span className="badge">{phase(item.id, item.status)}</span>
                </div>
                <small>{stamp(item.updated)}</small>
              </Link>
              <ReportPhotos reportId={item.id} preview={!live} />
            </article>
          ))}
        </section>
        <section className="stack">
          <div className="row between wrap">
            <h2>My cleanups</h2>
            <Link className="plain" href="/cleanups">
              Browse cleanups
            </Link>
          </div>
          {!joined.length && (!live || live.data.ownActivity?.status === "ready") && (
            <p>You have no joined cleanups.</p>
          )}
          {joined.map((item) => (
            <EventRow key={item.id} event={item} />
          ))}
          {withdrawals.length > 0 && (
            <AnimatedDisclosure className="entry" label="Withdrawn cleanup registrations">
              <ul>
                {withdrawals.map(({ event, updatedAt }) => (
                  <li key={event.id}>
                    <Link className="text-link" href={"/cleanups/" + event.id}>
                      {event.title}
                    </Link>{" "}
                    · {stamp(updatedAt)}
                  </li>
                ))}
              </ul>
            </AnimatedDisclosure>
          )}
        </section>
      </div>
      {live?.auth.session.status === "authenticated" && (
        <CitizenTools key={live.auth.session.profile.userId} userId={live.auth.session.profile.userId} />
      )}
    </>
  );
}
