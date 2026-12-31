"use client";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useMemo,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { usePathname } from "next/navigation";
import { Bell, ChevronRight, ClipboardCheck, MapPinned, Users, CalendarDays } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import {
  civicAction,
  sendPhoto,
  type DirectoryReport,
  type Snapshot,
  type Job,
  type Entry,
} from "@/lib/civic";
import { usePreview } from "./demo/Preview";
import { stamp, type Cleanup, type Point } from "./demo/fixtures";
import { CustomPopover } from "./Disclosure";
import { MapLoader } from "./MapLoader";
import { Gallery, ReportPhotos } from "./ReportPhotos";
import { CustomSelect } from "./CustomSelect";
import { notify } from "./Feedback";
import { HoldExit, Tap } from "./OverviewControls";
import { DataNotice } from "./DataNotice";
import { useEntrance } from "./Motion";

const Context = createContext<{
  data: Snapshot;
  refresh: () => Promise<void>;
  error: boolean;
  ready: boolean;
}>({ data: {}, refresh: async () => {}, error: false, ready: false });
export const useCivic = () => useContext(Context);
export function CivicBoundary({ children }: { children: ReactNode }) {
  const { live } = usePreview(),
    path = usePathname(),
    auth = live?.auth.session;
  if (
    !live ||
    !/^\/(my-activity|reports|operator|admin|cleanups)(\/|$)/.test(path) ||
    auth?.status === "loading"
  )
    return children;
  return (
    <CivicData key={auth?.status === "authenticated" ? auth.profile.userId + auth.profile.role : "public"}>
      {children}
    </CivicData>
  );
}
function CivicData({ children }: { children: ReactNode }) {
  const { events, clock, workspace, live } = usePreview();
  const session = live?.auth.session;
  const account = session?.status === "authenticated" ? session.profile.userId : "";
  useEffect(() => {
    if (workspace !== "Citizen") return;
    for (const e of events) {
      const until = Date.parse(e.start) - clock;
      if (!e.joined || e.status !== "Scheduled" || until <= 0 || until > 86400000) continue;
      const key = "cleanup-reminder:" + account + ":" + e.id + ":" + e.start;
      try {
        if (sessionStorage.getItem(key)) continue;
        sessionStorage.setItem(key, "1");
        notify(e.name + " starts " + stamp(e.start), "info");
      } catch {
        /* The persistent activity view still shows the schedule. */
      }
    }
  }, [events, clock, workspace, account]);
  const [snapshot, set] = useState<Snapshot>(),
    [error, fail] = useState(false);
  const path = usePathname();
  const ticket = useRef({ seq: 0 });
  const ref = useRef<string | undefined>(undefined);
  const refresh = useCallback(async () => {
    const seq = ++ticket.current.seq;
    const res = await getSupabaseBrowserClient()
      ?.rpc("civic_view", {})
      .abortSignal(AbortSignal.timeout(10000));
    if (seq !== ticket.current.seq) return;
    if (!res?.data || res.error) {
      fail(true);
      return;
    }
    fail(false);
    set(res.data);
    const latest = res.data.notifications?.[0];
    if (
      latest &&
      !latest.message.startsWith("Registration ") &&
      ref.current !== undefined &&
      ref.current !== latest.at
    )
      notify(latest.title + " · " + latest.message, "info");
    ref.current = latest?.at ?? "";
  }, []);
  useEffect(() => {
    const run = () => {
      if (!document.hidden) void refresh();
    };
    const counter = ticket.current;
    const timer = setInterval(run, 25000);
    run();
    window.addEventListener("focus", run);
    return () => {
      counter.seq++;
      clearInterval(timer);
      window.removeEventListener("focus", run);
    };
  }, [refresh, path]);
  return (
    <Context.Provider value={{ data: snapshot ?? {}, refresh, error, ready: !!snapshot }}>
      {error && (
        <DataNotice error retry={() => void refresh()}>
          Civic history unavailable. Check the connection and workflow migration.
        </DataNotice>
      )}
      {children}
    </Context.Provider>
  );
}
function Timeline({ rows }: { rows?: Entry[] }) {
  const ref = useRef<HTMLOListElement>(null);
  useEntrance(ref, String(rows?.length), "li");
  if (!rows?.length) return null;
  return (
    <ol className="case-trail" ref={ref}>
      {[...rows].reverse().map((r, i) => (
        <li key={r.at + i}>
          <strong>{r.action}</strong>
          {r.phase && " · " + r.phase}
          <small>
            {r.by && r.by + " · "}
            {stamp(r.at)}
          </small>
          {r.note && <p>{r.note}</p>}
        </li>
      ))}
    </ol>
  );
}
function FileGallery({ paths, kind }: { paths: string[]; kind: string }) {
  const stable = paths.join("|");
  const items = useMemo(() => stable.split("|").map((path) => ({ id: path, path, kind })), [stable, kind]);
  return <Gallery items={items} />;
}
const pk = (value?: string) =>
  value ? new Date(Date.parse(value) + 18000000).toISOString().slice(0, 16) : "";
function ScheduleFields({
  job,
  proposal,
  source,
}: {
  job?: Job;
  proposal: boolean;
  source?: DirectoryReport;
}) {
  const { events } = usePreview(),
    event = events.find((e) => e.id === job?.event);
  const [pin, place] = useState<Point | undefined>(
    event?.point ??
      (source?.lat != null && source.lng != null
        ? [source.lat, source.lng]
        : job
          ? [job.lat, job.lng]
          : undefined),
  );
  return (
    <>
      <label className="field">
        Cleanup title
        <input
          required
          name="title"
          minLength={2}
          maxLength={100}
          defaultValue={event?.name ?? job?.title ?? (source ? source.title + " cleanup" : "")}
        />
      </label>
      <label className="field">
        Public meeting point
        <input
          required
          name="place"
          minLength={2}
          maxLength={200}
          defaultValue={event?.area ?? job?.place ?? (source?.area === "Karachi" ? "" : (source?.area ?? ""))}
        />
      </label>
      <small>Choose a safe public meeting point on the map. This pin becomes public after approval.</small>
      <div className="case-map">
        <MapLoader
          items={[]}
          citywide
          focus={pin}
          pins={pin ? [pin] : []}
          onPin={place}
          onPinMove={(_, point) => place(point)}
          pinLabels={["Meet"]}
        />
      </div>
      <input type="hidden" name="lat" value={pin?.[0] ?? ""} />
      <input type="hidden" name="lng" value={pin?.[1] ?? ""} />
      <small>{pin ? pin.map((v) => v.toFixed(5)).join(", ") : "Tap the map to set a location"}</small>
      <div className="case-fields">
        <label className="field">
          {proposal ? "Suggested start" : "Starts"} · PKT
          <input
            type="datetime-local"
            required
            name="start"
            defaultValue={pk(event?.start ?? job?.suggested)}
          />
        </label>
        {!proposal && (
          <label className="field">
            Ends · PKT
            <input type="datetime-local" required name="end" defaultValue={pk(event?.end)} />
          </label>
        )}
      </div>
      {!proposal && (
        <>
          <div className="case-fields">
            <label className="field">
              Organizer · public name
              <input
                required
                name="organizer"
                minLength={2}
                maxLength={80}
                defaultValue={job?.organizer ?? "City operations"}
              />
            </label>
            <label className="field">
              Volunteer capacity
              <input
                type="number"
                name="capacity"
                min={1}
                max={10000}
                required
                defaultValue={event?.capacity}
              />
            </label>
          </div>
          <label className="field">
            Public instructions
            <textarea
              required
              name="instructions"
              minLength={5}
              maxLength={500}
              defaultValue={job?.instructions ?? ""}
            />
          </label>
        </>
      )}
    </>
  );
}
const words: Record<string, string> = {
  Create: "Create cleanup",
  Propose: "Propose a cleanup",
  Publish: "Approve & publish",
  Assign: "Assign operator",
  Start: "Start work",
  Approve: "Approve resolution",
  Return: "Return for more work",
  Duplicate: "Link duplicate",
  Respond: "Send information",
  Reopen: "Request reopening",
  Cancel: "Cancel event",
  Profile: "Display & privacy",
  Attach: "Upload photo",
};
function Action({
  initialReport = "",
  cmd,
  job,
  photo,
  label,
  person,
  present,
}: {
  initialReport?: string;
  cmd: string;
  job?: Job;
  photo?: string;
  label?: string;
  person?: string;
  present?: boolean;
}) {
  const { live } = usePreview(),
    { data, refresh } = useCivic();
  const [open, set] = useState(false),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  const id = useRef<string | null>(null);
  const [selected, selectReport] = useState(initialReport);
  const canChoose = cmd === "Propose" || cmd === "Create";
  const choices = canChoose ? data.directory?.filter((r) => r.id && r.phase === "Verified") : [];
  const source = choices?.find((r) => r.id === selected);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const decision = ["Cancel", "Reject", "Approve", "Duplicate", "Remove registration"].includes(cmd);
  useEntrance(formRef, String(open), ":scope > .field, :scope > .case-fields");
  const action = label ?? words[cmd] ?? cmd;
  const note = [
    "Reject",
    "Duplicate",
    "Request information",
    "Respond",
    "Resubmit",
    "Reopen",
    "Submit completion",
    "Approve",
    "Return",
    "Cancel",
    "Create",
    "Propose",
  ].includes(cmd);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || (decision && !confirmed.current)) return;
    confirmed.current = false;
    const form = e.currentTarget,
      dialog = form.closest("dialog");
    working(true);
    fail("");
    try {
      const values = Object.fromEntries(new FormData(form));
      let photoFailed = false;
      const proposalPhoto = values.proof;
      delete values.proof;
      if (cmd === "Attach" && job) {
        const file = values.image;
        if (!(file instanceof File)) throw Error("Select an image.");
        await sendPhoto(job, photo!, file);
      } else {
        const payload: Record<string, unknown> = {
          ...values,
          id: job?.id ?? (id.current ??= crypto.randomUUID()),
          revision: job?.revision,
          consent: values.consent === "on",
          present,
        };
        if (person) payload.person = person;
        if (values.start) {
          if (!values.lat || !values.lng) throw Error("Select the meeting point on the map.");
          payload.start = values.start + ":00+05:00";
          if (values.end) payload.end = values.end + ":00+05:00";
        }
        if (canChoose && selected) {
          if (!source) throw Error("Select a report still available for cleanup.");
          if (cmd === "Create") {
            const report = data.jobs?.find((j) => j.report === selected && j.phase === "Verified");
            if (!report) throw Error("Refresh the report before scheduling.");
            await civicAction("Publish", { ...payload, id: report.id, revision: report.revision });
          } else await civicAction("Propose", { ...payload, sourceReport: selected });
        } else await civicAction(cmd, payload);
        if (cmd === "Propose" && proposalPhoto instanceof File && proposalPhoto.size) {
          try {
            await sendPhoto({ id: String(payload.id), revision: 1 }, "Proposal", proposalPhoto);
          } catch {
            photoFailed = true;
          }
        }
      }
      await Promise.all([refresh(), live?.refresh()]);
      id.current = null;
      dialog?.close();
      if (photoFailed) notify("Proposal saved. Photo failed. Retry under My Activity.", "error");
      else
        notify(
          cmd === "Propose" ? "Proposal received. Track it in My Activity." : "Saved · " + action,
          "success",
        );
    } catch (err) {
      fail(err instanceof Error ? err.message : "Unable to save. Retry.");
    } finally {
      working(false);
    }
  }
  return (
    <CustomPopover
      className="case-action"
      label={action}
      onChange={(value) => {
        set(value);
        if (value) selectReport(initialReport);
        fail("");
      }}
    >
      {open && (
        <form ref={formRef} className="stack civic" onSubmit={save}>
          {job && (
            <small>
              {job.title} · {job.phase}
            </small>
          )}
          {canChoose && (
            <label className="field">
              Organize around a report
              <CustomSelect
                value={selected}
                aria-label="Choose an existing report"
                onChange={(e) => selectReport(e.target.value)}
              >
                <option value="">Standalone cleanup</option>
                {choices?.map((r) => (
                  <option key={r.id} value={r.id!}>
                    {reportCaption(r)}
                  </option>
                ))}
                {selected && !source && (
                  <option disabled value={selected}>
                    Report no longer available
                  </option>
                )}
              </CustomSelect>
              <small>
                {source
                  ? "Approximate location only. Confirm the public meeting point below."
                  : choices?.length
                    ? "Only verified, unassigned reports can be scheduled."
                    : "No verified reports awaiting a cleanup."}
              </small>
            </label>
          )}
          {["Publish", "Create", "Reschedule", "Propose"].includes(cmd) && (
            <ScheduleFields key={selected} source={source} job={job} proposal={cmd === "Propose"} />
          )}
          {cmd === "Profile" && (
            <>
              <label className="field">
                Display name
                <input required name="title" minLength={2} maxLength={60} defaultValue={data.alias ?? ""} />
              </label>
              <label className="row">
                <input type="checkbox" name="consent" defaultChecked={data.consent} />
                Show this name publicly on events I join
              </label>
              <small>Leave unchecked to stay private. Never include contact information.</small>
            </>
          )}
          {cmd === "Assign" && (
            <label className="field">
              Responsible operator
              <CustomSelect required name="person" defaultValue="">
                <option value="">Choose operator</option>
                {data.operators?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </CustomSelect>
            </label>
          )}
          {cmd === "Duplicate" && (
            <label className="field">
              Original verified report
              <CustomSelect required name="person" defaultValue="">
                <option value="">Choose report</option>
                {data.jobs
                  ?.filter(
                    (j) =>
                      j.report &&
                      j.id !== job?.id &&
                      [
                        "Verified",
                        "Assigned",
                        "In Progress",
                        "Cleanup Scheduled",
                        "Awaiting Final Approval",
                        "Resolved",
                      ].includes(j.phase),
                  )
                  .map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} · {j.place} · {stamp(j.history[0].at)}
                    </option>
                  ))}
              </CustomSelect>
            </label>
          )}
          {note && (
            <label className="field">
              {cmd === "Approve" && job?.event
                ? "Public completion summary"
                : cmd === "Create" || cmd === "Propose"
                  ? "Cleanup description"
                  : "Reason or details"}
              <textarea required minLength={8} maxLength={500} name="note" />
              <small>Use 8–500 characters. Avoid personal or sensitive information.</small>
            </label>
          )}
          {cmd === "Propose" && (
            <label className="field">
              Private site photo · optional
              <input type="file" name="proof" accept="image/jpeg,image/png,image/webp" />
              <small>JPG, PNG or WebP up to 5 MB. Add more in My Activity.</small>
            </label>
          )}
          {photo && (
            <label className="field">
              {photo} photo · {photo === "Cover" ? "public" : "private"}
              <input required type="file" name="image" accept="image/jpeg,image/png,image/webp" />
              <small>JPG, PNG or WebP · 5 MB max</small>
            </label>
          )}
          {cmd === "Approve" && (
            <p>
              Check the completion photos before approval. This closes the work
              {job?.report ? " and resolves the report" : ""}.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {decision ? (
            busy ? (
              <p role="status">Saving…</p>
            ) : (
              <HoldExit
                decision
                label={action}
                action={async () => {
                  if (formRef.current?.reportValidity()) {
                    confirmed.current = true;
                    formRef.current.requestSubmit();
                  }
                  return false;
                }}
              />
            )
          ) : (
            <Tap type="submit" busy={busy}>
              {busy ? "Saving…" : "Confirm " + action.toLowerCase()}
            </Tap>
          )}
        </form>
      )}
    </CustomPopover>
  );
}
function Work({ job: j, standalone = false }: { job: Job; standalone?: boolean }) {
  const { workspace, events, issues, clock } = usePreview();
  const { data } = useCivic();
  const linked = data.links?.find((l) => l.proposal === j.id);
  const linkedReport = linked && data.directory?.find((r) => r.id === linked.report);
  const drawer = useRef<HTMLDivElement>(null);
  useEntrance(drawer, j.id, ":scope > .row, :scope > .case-buttons, :scope > .case-map");
  const admin = workspace === "Admin",
    owner = workspace === "Citizen",
    worker = admin || workspace === "Operator",
    event = events.find((e) => e.id === j.event);
  const r = issues.find((i) => i.id === j.report);
  const phase = j.phase,
    queue = phase === "Pending Review" || phase === "Reopened",
    scheduled = phase === "Cleanup Scheduled" && !linked?.event,
    started = !!event && Date.parse(event.start) <= clock;
  const actions: string[] = [];
  if (admin) {
    if (queue) actions.push(j.report ? "Verify" : "Publish", "Request information");
    if (queue || phase === "Additional Information Required") {
      actions.push("Reject");
      if (j.report) actions.push("Duplicate");
    }
    if (phase === "Verified") actions.push("Publish");
    if (["Verified", "Assigned", "Cleanup Scheduled"].includes(phase)) actions.push("Assign");
    if (scheduled && !started) actions.push("Reschedule");
    if (j.event && (scheduled || phase === "In Progress")) actions.push("Cancel");
    if (phase === "Awaiting Final Approval") actions.push("Approve", "Return");
  }
  if (worker && (phase === "Assigned" || (scheduled && started))) actions.push("Start");
  if (worker && phase === "In Progress") actions.push("Submit completion");
  if (owner && phase === "Additional Information Required") actions.push("Respond");
  if (owner && phase === "Rejected") actions.push("Resubmit");
  if (owner && phase === "Resolved") actions.push("Reopen");
  return (
    <div className="civic stack" ref={drawer}>
      {!standalone && (
        <div className="row between wrap">
          <span className="badge">{phase}</span>
          <small>
            {j.reporter && "Reported by " + j.reporter}
            {r && (j.reporter ? " · " : "") + r.severity + " severity"}
          </small>
        </div>
      )}
      {!standalone && <p>{j.detail}</p>}
      <small>
        {!standalone && j.place}
        {j.suggested && " · Suggested " + stamp(j.suggested)}
        {j.staff && (standalone ? "Assigned to " : " · Assigned to ") + j.staff}
      </small>
      {linkedReport && (
        <Link className="text-link" href={"/reports/" + linkedReport.id}>
          Linked report · {reportCaption(linkedReport)}
        </Link>
      )}
      {linked?.event && (
        <Link className="text-link" href={"/cleanups/" + linked.event}>
          View published cleanup
        </Link>
      )}
      {j.original && (
        <Link className="text-link" href={"/reports/" + j.original}>
          View original report
        </Link>
      )}
      {j.event && (
        <Link className="text-link" href={"/cleanups/" + j.event}>
          {event?.name ?? "Open event"} · {event && stamp(event.start)}
        </Link>
      )}
      <div className="case-buttons">
        {actions.map((cmd) => (
          <Action
            key={cmd}
            cmd={cmd}
            job={j}
            label={
              cmd === "Publish" && j.report
                ? "Schedule cleanup"
                : cmd === "Assign" && j.event
                  ? "Assign coordinator"
                  : undefined
            }
          />
        ))}
        {j.kind === "Proposal" &&
          owner &&
          ["Pending Review", "Additional Information Required"].includes(phase) && (
            <Action cmd="Attach" job={j} photo="Proposal" label="Add proposal photo" />
          )}
        {worker && phase === "In Progress" && (
          <Action cmd="Attach" job={j} photo="Completion" label="Add completion photo" />
        )}
        {admin && scheduled && <Action cmd="Attach" job={j} photo="Cover" label="Add public cover" />}
      </div>
      {scheduled && !started && worker && (
        <small>Attendance and work start unlock at the scheduled time.</small>
      )}
      {worker && j.event && (
        <section className="stack">
          <h3>Attendance · {j.people?.filter((p) => p.state === "joined").length ?? 0} joined</h3>
          {j.people?.map((p, i) => (
            <div className="case-person" key={p.id}>
              <span>{p.name[0]}</span>
              <div>
                <strong>
                  {p.name} · Volunteer {i + 1}
                </strong>
                <small>
                  {p.state === "withdrawn"
                    ? "Withdrawn"
                    : p.present === null
                      ? "Not recorded"
                      : p.present
                        ? "Attended"
                        : "Absent"}
                </small>
              </div>
              {p.state === "joined" && (
                <div className="case-buttons">
                  {started &&
                    (scheduled || phase === "In Progress") &&
                    [true, false].map((v) => (
                      <Action
                        key={String(v)}
                        job={j}
                        cmd="Attendance"
                        person={p.id}
                        present={v}
                        label={v ? "Present" : "Absent"}
                      />
                    ))}
                  {admin && scheduled && !started && (
                    <Action job={j} cmd="Remove registration" person={p.id} />
                  )}
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      <div className="case-fields">
        {!standalone && j.report && workspace !== "Operator" && (
          <div>
            <h3>Before</h3>
            <ReportPhotos reportId={j.report} preview={false} />
          </div>
        )}
        {["Proposal", "Completion", "Cover"].map((kind) => {
          const files = j.files?.filter((f) => f.kind === kind);
          return files?.length ? (
            <div key={kind}>
              <h3>
                {kind === "Completion"
                  ? "After · " + files.filter((f) => f.round === j.round).length + " current"
                  : kind}
              </h3>
              <FileGallery kind={kind} paths={files.map((f) => f.path)} />
            </div>
          ) : null;
        })}
      </div>
      {!standalone && (
        <div className="case-map">
          <MapLoader
            citywide
            focus={[j.lat, j.lng]}
            items={[]}
            pins={[[j.lat, j.lng]]}
            pinLabels={["Site"]}
          />
        </div>
      )}
      <h3>Activity history</h3>
      <Timeline rows={j.history} />
    </div>
  );
}

function CaseDrawer({ job }: { job: Job }) {
  const [open, set] = useState(false);
  return (
    <CustomPopover className="case-drawer" label="Review details" title={job.title} onChange={set}>
      {open && <Work job={job} />}
    </CustomPopover>
  );
}
export function CivicReport({ id }: { id: string }) {
  const { data } = useCivic();
  const job = data.jobs?.find((j) => j.id === id);
  return job ? <Work job={job} standalone /> : null;
}
export function Phase({ id, fallback }: { id: string; fallback: string }) {
  const { data } = useCivic();
  return (
    <>
      {data.jobs?.find((j) => j.id === id)?.phase ?? (fallback === "Pending" ? "Pending Review" : fallback)}
    </>
  );
}
export function CivicQueue({ view }: { view: "Operator" | "Citizen" | "Admin" | "Overview" }) {
  const { live, events, clock } = usePreview(),
    { data, ready } = useCivic();
  const [filter, set] = useState(""),
    [query, search] = useState("");
  if (!live) return null;
  if (!ready) return <small role="status">Waiting for workflow records…</small>;
  const citizen = view === "Citizen",
    admin = view === "Admin",
    overview = view === "Overview";
  const all = (data.jobs ?? []).filter((j) =>
    overview
      ? ["Pending Review", "Reopened", "Awaiting Final Approval"].includes(j.phase)
      : view === "Operator"
        ? !["Completed", "Resolved"].includes(j.phase)
        : j.kind === "Proposal" &&
          (citizen || (!j.event && !data.links?.some((l) => l.proposal === j.id && l.event))),
  );
  const jobs = all.filter(
    (j) =>
      (!filter || filter === j.phase) &&
      (j.title + " " + j.place).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const joined = events.filter((e) => e.joined);
  return (
    <section className="panel civic stack">
      <div className="row between wrap">
        <h2>
          <ClipboardCheck size={18} />{" "}
          {overview
            ? "Awaiting review"
            : view === "Operator"
              ? "Assigned fieldwork"
              : citizen
                ? "My cleanup proposals"
                : "Cleanup proposals"}{" "}
          · {all.length}
        </h2>
        <div className="case-buttons">
          {(citizen || admin) && <Action cmd={admin ? "Create" : "Propose"} />}
          {!overview && <Action cmd="Profile" />}
        </div>
      </div>
      {(all.length > 2 || query || filter) && (
        <div className="case-fields">
          <label className="field">
            Search
            <input type="search" value={query} onChange={(e) => search(e.target.value)} />
          </label>
          <label className="field">
            Stage
            <CustomSelect value={filter} onChange={(e) => set(e.target.value)}>
              <option value="">All stages</option>
              {[...new Set(all.map((j) => j.phase))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </CustomSelect>
          </label>
        </div>
      )}
      <div className="case-list">
        {jobs.map((j) => (
          <article className="case-row" key={j.id}>
            <div>
              <strong>{j.title}</strong>
              <small>
                {j.kind} · {j.place} · {stamp(j.history[0].at)}
              </small>
            </div>
            <span className="badge">{j.phase}</span>
            <CaseDrawer job={j} />
          </article>
        ))}
        {!jobs.length && (
          <small>
            {citizen ? "Propose a local cleanup and track its approval here." : "No matching work right now."}
          </small>
        )}
      </div>
      {!overview && (
        <div className="case-buttons">
          <CustomPopover label={"Notifications · " + (data.notifications?.length ?? 0)}>
            <div className="case-list">
              {!data.notifications?.length && <p>No updates yet.</p>}
              {data.notifications?.map((n, i) => (
                <article className="case-row" key={i}>
                  <Bell size={16} />
                  <div>
                    <strong>{n.title}</strong>
                    <p>
                      {n.message} · {n.phase}
                    </p>
                    <small>{stamp(n.at)}</small>
                  </div>
                </article>
              ))}
            </div>
          </CustomPopover>
          {citizen && (
            <CustomPopover label="Participation history">
              {joined.map((e) => (
                <Link key={e.id} href={"/cleanups/" + e.id} className="case-row">
                  <div>
                    <strong>{e.name}</strong>
                    <small>
                      {stamp(e.start)} · {e.status} ·{" "}
                      {attendance(data.events?.find((i) => i.id === e.id)?.present)}
                    </small>
                  </div>
                  <ChevronRight />
                </Link>
              ))}
              {!joined.length && <small>No registrations.</small>}
            </CustomPopover>
          )}
        </div>
      )}
      {citizen &&
        joined
          .filter(
            (e) =>
              e.status === "Scheduled" &&
              Date.parse(e.start) >= clock &&
              Date.parse(e.start) - clock <= 86400000,
          )
          .map((e) => (
            <Link className="case-row" key={e.id} href={"/cleanups/" + e.id}>
              <CalendarDays size={18} />
              {e.name} starts within 24 hours · {stamp(e.start)}
            </Link>
          ))}
    </section>
  );
}
function attendance(v?: boolean | null) {
  return v === true ? "Attended" : v === false ? "Absent" : "Attendance pending";
}
function reportCaption(r: DirectoryReport) {
  return [
    r.title,
    r.area,
    r.lat != null && r.lng != null ? r.lat.toFixed(3) + ", " + r.lng.toFixed(3) : "",
    r.day,
    r.severity,
    r.demo ? "Demo" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function CommunityReports() {
  const { data, ready } = useCivic();
  const { workspace, live } = usePreview();
  const [query, search] = useState(""),
    [filter, set] = useState("");
  if (!live || !["Citizen", "Admin"].includes(workspace ?? "")) return null;
  const rows = data.directory ?? [];
  const visible = rows.filter(
    (r) =>
      (!filter || r.phase === filter) && reportCaption(r).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <CustomPopover className="case-drawer" label="Community reports" title="Community reports">
      <div className="stack civic">
        <small>
          Public reports show an approximate pin. Reports under review or rejected show only a summary.
        </small>
        <label className="field">
          Search reports
          <input
            type="search"
            placeholder="Category, area or severity"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label className="field">
          Status
          <CustomSelect value={filter} onChange={(e) => set(e.target.value)}>
            <option value="">All stages</option>
            {[...new Set(rows.map((r) => r.phase))].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </CustomSelect>
        </label>
        <small role="status">
          {!ready
            ? "Loading reports…"
            : !data.directory
              ? "Report directory unavailable."
              : visible.length + " of " + rows.length + " reports"}
        </small>
        {visible.map((r, i) => (
          <article className="stack case-row" key={r.id ?? i}>
            <div>
              <strong>
                {r.title}
                {r.demo ? " · Demo" : ""}
              </strong>
              <small>
                {r.day} · {r.severity} severity · {r.phase}
              </small>
              {r.id && (
                <Link className="text-link" href={"/reports/" + r.id}>
                  {r.area} · View report
                </Link>
              )}
            </div>
            {r.id && r.phase === "Verified" && (
              <Action
                cmd={workspace === "Admin" ? "Create" : "Propose"}
                initialReport={r.id}
                label={workspace === "Admin" ? "Schedule cleanup" : "Propose cleanup"}
              />
            )}
          </article>
        ))}
      </div>
    </CustomPopover>
  );
}
export function Propose() {
  const { workspace, live } = usePreview();
  if (live && workspace === "Admin") return <Action cmd="Create" />;
  return live && workspace === "Citizen" ? (
    <Action cmd="Propose" />
  ) : (
    <Link className="plain" href={live ? "/login" : "/my-activity"}>
      {live ? "Citizen sign in" : "My activity"}
    </Link>
  );
}
export function CaseButton({ id, event = false }: { id: string; event?: boolean }) {
  const { data } = useCivic();
  const job = data.jobs?.find((j) => (event ? j.event === id : j.id === id));
  return job ? (
    <div className="case-row">
      <span className="badge">{job.phase}</span>
      <CaseDrawer job={job} />
    </div>
  ) : null;
}
export function EventContext({ event }: { event: Cleanup }) {
  const { data } = useCivic(),
    info = data.events?.find((e) => e.id === event.id);
  const names = info?.names ?? [];
  return (
    <section className="stack civic">
      {info?.cover && (
        <div className="case-cover">
          <FileGallery paths={[info.cover]} kind="Cover" />
        </div>
      )}
      <h3>
        <Users size={17} /> {info?.organizer ?? "Community cleanup"}
      </h3>
      <small>
        {info?.phase ?? event.status}
        {event.joined && " · " + attendance(info?.present)}
      </small>
      {info?.instructions && <p>{info.instructions}</p>}
      <div className="case-buttons">
        {names.map((n, i) => (
          <span className="case-person" key={i}>
            <span>{n[0]}</span>
            {n}
          </span>
        ))}
      </div>
      {event.count > 0 && <small>Only volunteers who opt in are named.</small>}
      <a
        className="plain row"
        target="_blank"
        rel="noreferrer"
        href={"https://www.google.com/maps/dir/?api=1&destination=" + event.point.join(",")}
      >
        <MapPinned size={17} /> Directions to meeting point
      </a>
      <Timeline rows={info?.history} />
      <CaseButton event id={event.id} />
    </section>
  );
}
