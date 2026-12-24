"use client";

import { Analytics, Resources } from "./Charts";
import { Count, useEntrance } from "./Motion";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePreview } from "./demo/Preview";
import { checkLabel, stamp, type Cleanup, type Report } from "./demo/fixtures";
import { Availability } from "./Shared";
import { ScreenHeading } from "./ScreenHeading";

export function Operator() {
  const { camps, setCamps, assignedId } = usePreview();
  const camp = camps.find((item) => item.id === assignedId);
  const [saved, setSaved] = useState(false);
  if (!camp) return <p role="alert">No assigned station found.</p>;
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const checkedAt = Date.now();
    setCamps((previous) =>
      previous.map((item) =>
        item.id === assignedId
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
      <ScreenHeading section="Operator · Assigned station" title={camp.name} />
      <div className="split">
        <section className="stack">
          <h2>{camp.area}</h2>
          <p>{camp.hours}</p>
          <p>
            <Availability camp={camp} /> · {checkLabel(camp)}
          </p>
          <p>
            Water {camp.water ? "available" : "unavailable"} · Shade{" "}
            {camp.shade ? "available" : "unavailable"}
          </p>
          <Resources camps={[camp]} />
          <Link className="text-link" href="/">
            Explore Karachi East
          </Link>
        </section>
        <form className="panel stack" onSubmit={save} onChange={() => setSaved(false)}>
          <h2>Confirm station status</h2>
          <label className="row">
            <input type="checkbox" name="open" defaultChecked={camp.open} />
            Station open
          </label>
          <label className="row">
            <input type="checkbox" name="water" defaultChecked={camp.water} />
            Water available
          </label>
          <label className="row">
            <input type="checkbox" name="shade" defaultChecked={camp.shade} />
            Shade available
          </label>
          <button className="btn">Update demo station</button>
          {saved && <p role="status">Updated in this demo. The map now reflects this check.</p>}
        </form>
      </div>
    </>
  );
}

function Schedule({ report }: { report: Report }) {
  const { setEvents, setIssues } = usePreview();
  const [error, setError] = useState("");
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const start = String(data.get("start")) + ":00+05:00";
    const end = String(data.get("end")) + ":00+05:00";
    const name = String(data.get("name")).trim();
    const area = String(data.get("venue")).trim();
    if (
      !area ||
      !name ||
      !(Date.parse(start) > Date.now() && Date.parse(end) > Date.parse(start))
    ) {
      return setError("Enter a title, a public venue and a future start followed by a later end.");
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
        item.id === report.id
          ? { ...item, status: "Scheduled", updated: new Date().toISOString() }
          : item,
      ),
    );
  }
  return (
    <details>
      <summary className="text-link cursor-pointer py-2">Schedule a cleanup</summary>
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
          <input type="datetime-local" name="start" required />
        </label>
        <label className="field">
          Ends in Karachi
          <input type="datetime-local" name="end" required />
        </label>
        <label className="field">
          Volunteer capacity
          <input type="number" name="capacity" min="1" step="1" required />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="btn">Create demo cleanup</button>
      </form>
    </details>
  );
}

function Moderation() {
  const { issues, setIssues } = usePreview();
  function review(id: string, status: "Verified" | "Rejected") {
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
      <p>
        Check for duplicates, sensitive details and a suitable public location before verification.
      </p>
      {issues.map((item) => (
        <article key={item.id} className="entry">
          <small>
            {item.status} · {item.severity} severity · {stamp(item.created)}
          </small>
          <h3>
            <Link href={"/reports/" + item.id}>
              {item.name} · {item.area}
            </Link>
          </h3>
          <p>{item.description}</p>
          {item.status === "Pending" && (
            <div className="row">
              <button className="btn" onClick={() => review(item.id, "Verified")}>
                Verify
              </button>
              <button className="btn outline" onClick={() => review(item.id, "Rejected")}>
                Reject
              </button>
            </div>
          )}
          {item.status === "Verified" && <Schedule report={item} />}
        </article>
      ))}
    </section>
  );
}

function ManageEvents() {
  const { events, setEvents, setIssues } = usePreview();
  const [error, setError] = useState("");
  function manage(event: Cleanup, complete: boolean, now: Date, summary?: string) {
    setError("");
    if (complete && (!summary || now.getTime() < Date.parse(event.start))) {
      return setError("Completion requires a summary and an event that has started.");
    }
    setEvents((previous) =>
      previous.map((item) =>
        item.id === event.id
          ? { ...item, status: complete ? "Completed" : "Cancelled", summary }
          : item,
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
      {error && <p role="alert">{error}</p>}
      {events.map((event) => (
        <article key={event.id} className="entry">
          <h3>
            <Link href={"/cleanups/" + event.id}>{event.name}</Link>
          </h3>
          <p>
            {event.status} · {stamp(event.start)} · {event.count} of {event.capacity} joined
          </p>
          {event.status === "Scheduled" && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                manage(
                  event,
                  true,
                  new Date(),
                  String(new FormData(e.currentTarget).get("summary")).trim(),
                );
              }}
            >
              <label className="field">
                Completion note
                <textarea required maxLength={500} name="summary" />
              </label>
              <div className="row wrap">
                <button className="btn">Complete and resolve</button>
                <button
                  className="btn outline"
                  type="button"
                  onClick={() => manage(event, false, new Date())}
                >
                  Cancel event
                </button>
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
  const { camps, issues, events } = usePreview();
  const [tab, setTab] = useState("Stations");
  const [stale, setStale] = useState(false);
  const dashboard = useRef<HTMLDivElement>(null);
  useEntrance(dashboard, tab, ".plot,.entry");
  const pending = issues.filter((item) => item.status === "Pending").length;
  const scheduled = events.filter((event) => event.status === "Scheduled").length;
  const open = camps.filter((camp) => camp.open).length;
  const visible = camps.filter((camp) => !stale || (camp.age !== null && camp.age >= 60));
  return (
    <>
      <ScreenHeading section="Admin" title="Karachi operations" />
      <div className="overview">
        <span>
          <Count value={open} />
          Open {open === 1 ? "station" : "stations"}
        </span>
        <span>
          <Count value={pending} />
          Pending {pending === 1 ? "report" : "reports"}
        </span>
        <span>
          <Count value={scheduled} />
          Scheduled {scheduled === 1 ? "cleanup" : "cleanups"}
        </span>
      </div>{" "}
      <div className="tabs">
        {["Stations", "Reports", "Cleanups"].map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="dashboard" ref={dashboard}>
        <aside className="analytics" aria-label={tab + " analytics"}>
          <Analytics tab={tab} />
        </aside>
        <div className="records">
          {tab === "Reports" && <Moderation />}
          {tab === "Cleanups" && <ManageEvents />}
          {tab === "Stations" && (
            <section className="stack">
              <div className="row between wrap">
                <h2>Station directory</h2>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={stale}
                    onChange={(e) => setStale(e.target.checked)}
                  />
                  Stale checks only
                </label>
              </div>
              {!visible.length && <p>No stale checks.</p>}
              {visible.map((camp) => (
                <article className="entry" key={camp.id}>
                  <div className="row between wrap">
                    <h3>{camp.name}</h3>
                    <Availability camp={camp} />
                  </div>
                  <p>
                    {camp.area} · {checkLabel(camp)} ·{" "}
                    {camp.state === "unconfirmed"
                      ? "Resources unknown"
                      : "Water " +
                        (camp.water ? "yes" : "no") +
                        " · Shade " +
                        (camp.shade ? "yes" : "no")}
                  </p>
                </article>
              ))}
            </section>
          )}
        </div>
      </div>{" "}
    </>
  );
}
