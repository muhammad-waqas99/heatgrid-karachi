"use client";
import {CustomSelect} from "./CustomSelect";

import { setParticipation } from "@/lib/city";
import { getCleanupRelief } from "@/lib/engine/cleanupRelief";
import { useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";
import { SearchBox } from "./Controls";
import { WeatherCard } from "./WeatherCard";
import { Capacity, Analytics, CitizenCharts } from "./Charts";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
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
import { CitizenTools, ReportTimeline } from "./CitizenTools";
import { Forecast } from "./Forecast";
import { CleanupChecklist } from "./CleanupChecklist";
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

export function EventList() {
  const { events, camps, clock, live } = usePreview();
  const [upcoming, setUpcoming] = useState(true);
  const [origin, setOrigin] = useState<Point>();
  const [query, setQuery] = useState("");
  const filtered = events
    .filter((e) => (e.name + " " + e.area).toLowerCase().includes(query.trim().toLowerCase()))
    .filter((event) => !upcoming || event.status === "Scheduled")
    .sort(
      (a, b) =>
        Number(b.status === "Scheduled") - Number(a.status === "Scheduled") ||
        (origin ? distance(origin, a.point) - distance(origin, b.point) : 0) ||
        Date.parse(a.start) - Date.parse(b.start),
    );
  return (
    <>
      <ScreenHeading section="Community Action" title="Community cleanups" />
      <div className="split event-list">
        <section>
          <SearchBox label="Search cleanups by area or name" value={query} onChange={setQuery} />
          <div className="row wrap mb-4">
            <Locate onPoint={setOrigin} />
            {origin && (
              <button className="plain" onClick={() => setOrigin(undefined)}>
                Clear nearest sort
              </button>
            )}
          </div>
          <label className="row mb-4">
            <input type="checkbox" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} />
            Scheduled events only
          </label>
          {!filtered.length && (!live || live.data.publicLayers.status === "ready") && (
            <p>
              {query
                ? "No matching cleanups."
                : upcoming
                  ? "No scheduled cleanups."
                  : "No published cleanups."}
            </p>
          )}
          {filtered.map((event) => (
            <div key={event.id} className="mb-4">
              <EventRow event={event} />
              {origin && <p>{metres(distance(origin, event.point))} away</p>}
              <small>
                {getNearbyCamps(event, camps, clock, live).length > 0
                  ? "Relief within 1 km"
                  : "No confirmed nearby point"}
              </small>
            </div>
          ))}
        </section>
        <div className="stack">
          <Weather />
          <Analytics tab="Cleanups" cleanups={filtered} />
          <h2>Organizing a cleanup</h2>
          <p>Report a waste hotspot so a coordinator can review it and schedule a community event.</p>
          <Link className="btn" href="/reports/new">
            Report an issue
          </Link>
        </div>
      </div>
    </>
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
  const event = events.find((item) => item.report === id && item.status !== "Cancelled");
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
          <h2>{report.area}</h2>
          <p>
            {report.status} · {report.severity} severity, reported by citizen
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
              <ReportTimeline reportId={id} />
              <EvidencePanel
                reportId={id}
                canUploadBefore={
                  workspace === "Citizen" &&
                  Boolean(report.own) &&
                  ["Pending", "Verified", "Scheduled"].includes(report.status)
                }
                completedEventId={
                  workspace === "Admin" && event?.status === "Completed" ? event.id : undefined
                }
              />
            </div>
          )}
          <ol className="timeline">
            <li>
              Reported <time dateTime={report.created}>{stamp(report.created)}</time>
            </li>
            <li>
              Last update <time dateTime={report.updated}>{stamp(report.updated)}</time>
            </li>
          </ol>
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
  const { events, setEvents, camps, clock, workspace, setWorkspace, live } = usePreview();
  const event = events.find((item) => item.id === id);
  const mutation = useMutation();
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 10000);
    return () => clearInterval(timer);
  }, []);
  if (!event && live?.data.publicLayers.status === "loading")
    return <DataNotice loading>Loading cleanup…</DataNotice>;
  if (!event) return <Missing title="Cleanup unavailable" />;
  const nearby = getNearbyCamps(event, camps, clock, live);
  const open = now && event.status === "Scheduled" && Date.parse(event.start) > now;
  async function toggle() {
    if (workspace !== "Citizen" || !event) return;
    if (live) {
      await mutation.run(
        () => setParticipation({ eventId: id, action: event.joined ? "leave" : "join" }),
        live.refresh,
        event.joined ? "You withdrew from this cleanup." : "Your place is reserved.",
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
          {mutation.message && (
            <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>
          )}
          <Link className="text-link" href={"/reports/" + event.report}>
            View linked report
          </Link>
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
  const own = issues.filter((item) => item.own);
  const reports = own
    .filter(
      (item) =>
        (!filter || item.status === filter) &&
        (item.name + " " + item.area).toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
  const joined = events.filter((item) => item.joined);
  const withdrawals =
    live?.data.ownActivity?.data?.memberships.filter((item) => item.state === "withdrawn") ?? [];
  return (
    <>
      <ScreenHeading section="Citizen" title="My activity" />
      <div className="citizen-hub">
        <div className="panel stack">
          <h2>Relief in Karachi</h2>
          <div className="row wrap">
            <Link href="/" className="btn">
              Find water and shade
            </Link>
            <Link href="/trip" className="btn outline">
              Plan a trip
            </Link>
            <Link href="/cleanups" className="text-link">
              Find a cleanup
            </Link>
          </div>
        </div>
        <WeatherCard />
      </div>
      <div className="toolstrip">
        <SearchBox label="Search my reports" value={search} onChange={setSearch} />
        <label className="field status-filter">
          Report status
          <CustomSelect value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {[...new Set(own.map((i) => i.status))].map((v) => (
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
            <Link className="btn" href="/reports/new">
              New report
            </Link>
          </div>
          {!reports.length && (!live || live.data.ownActivity?.status === "ready") && (
            <p>{own.length ? "No matching reports." : "Your submitted reports will appear here."}</p>
          )}
          {reports.map((item) => (
            <Link className="entry" key={item.id} href={"/reports/" + item.id}>
              <h3>{item.name}</h3>
              <div className="row between wrap">
                {item.area}
                <span className="badge">{item.status}</span>
              </div>
              <small>{stamp(item.updated)}</small>
            </Link>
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
            <details className="entry">
              <summary>Withdrawn cleanup registrations</summary>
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
            </details>
          )}
        </section>
      </div>
      {live?.auth.session.status === "authenticated" && (
        <CitizenTools key={live.auth.session.profile.userId} userId={live.auth.session.profile.userId} />
      )}
    </>
  );
}
