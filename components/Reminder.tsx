"use client";

import { Droplet, X } from "lucide-react";
import { notify } from "./Feedback";
import { ScreenHeading } from "./ScreenHeading";
import { usePreview } from "./demo/Preview";
import { OriginMenu, HoldExit, Tap } from "./OverviewControls";
import { CustomSelect } from "./CustomSelect";
import { useRef, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

const storageKey = "heatgrid-water-break";
const intervals = [0, 10, 900, 1800, 2700, 3600];
let fallback = "";
const choiceKey = storageKey + "-interval";
function validInterval(n: number) {
  return intervals.includes(n) || (Number.isInteger(n / 60) && n >= 60 && n <= 24 * 3600);
}
function previousInterval() {
  try {
    const n = Number(localStorage.getItem(choiceKey));
    return n && validInterval(n) ? n : 1800;
  } catch {
    return 1800;
  }
}
function remember(n: number) {
  try {
    localStorage.setItem(choiceKey, String(n));
  } catch {}
  window.dispatchEvent(new Event(storageKey));
}

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(storageKey, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(storageKey, update);
  };
}

function readReminder() {
  try {
    return localStorage.getItem(storageKey) ?? fallback;
  } catch {
    return fallback;
  }
}

function useReminder() {
  const saved = useSyncExternalStore(subscribe, readReminder, () => "");
  const [seconds, due] = saved.split(":").map(Number);
  return validInterval(seconds) && Number.isFinite(due) ? { seconds, due } : { seconds: 0, due: 0 };
}

export function setWaterBreakReminder(seconds: number, delay = seconds) {
  if (!validInterval(seconds)) return;
  fallback = `${seconds}:${seconds ? Date.now() + delay * 1000 : 0}`;
  try {
    localStorage.setItem(storageKey, fallback);
    if (seconds) localStorage.setItem(choiceKey, String(seconds));
  } catch {}
  window.dispatchEvent(new Event(storageKey));
}

const logKey = "heatgrid-intake-v1";
type Hydration = { goal: number; start: string; end: string; alerts: boolean; days: Record<string, number> };
let local = "";
function snapshot() {
  try {
    return localStorage.getItem(logKey) ?? local;
  } catch {
    return local;
  }
}
function parse(raw: string): Hydration {
  const empty = { goal: 2000, start: "00:00", end: "00:00", alerts: false, days: {} };
  try {
    const data = JSON.parse(raw);
    return data?.goal > 0 && data.days ? { ...empty, ...data } : empty;
  } catch {
    return empty;
  }
}
function save(change: Partial<Hydration>) {
  local = JSON.stringify({ ...parse(snapshot()), ...change });
  try {
    localStorage.setItem(logKey, local);
  } catch {
    notify("Device storage unavailable. Changes last until refresh.", "warning");
  }
  window.dispatchEvent(new Event(storageKey));
}
function allowedNow({ start, end }: Hydration) {
  const now = new Date(),
    time = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  return start === end || (start < end ? time >= start && time < end : time >= start || time < end);
}
function sendOnce(due: number) {
  const send = () => {
    try {
      if (
        localStorage.getItem(logKey + "-last") === String(due) ||
        !parse(snapshot()).alerts ||
        Notification.permission !== "granted"
      )
        return;
      localStorage.setItem(logKey + "-last", String(due));
      new Notification("Time for a water break", {
        body: "Pause somewhere shaded when you can.",
        tag: "heatgrid-water",
      });
    } catch {
      /* In-app prompt remains available if system notifications are blocked. */
    }
  };
  if (navigator.locks) void navigator.locks.request("heatgrid-alert", send);
  else send();
}
export function ReminderProvider({ children }: { children: ReactNode }) {
  const { seconds, due } = useReminder();
  const [reached, setReached] = useState(0);
  const settings = useSyncExternalStore(subscribe, snapshot, () => "");
  const visible = Boolean(due && reached === due && allowedNow(parse(settings)));

  useEffect(() => {
    if (!due || visible) return;
    function check() {
      if (document.visibilityState === "visible" && Date.now() >= due && allowedNow(parse(snapshot()))) {
        setReached(due);
        sendOnce(due);
      }
    }
    let timer: ReturnType<typeof setInterval> | undefined;
    function watching() {
      clearInterval(timer);
      if (document.visibilityState === "visible") {
        check();
        timer = setInterval(check, 1000);
      }
    }
    watching();
    document.addEventListener("visibilitychange", watching);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", watching);
    };
  }, [due, visible, settings]);

  return (
    <>
      {children}
      {visible && (
        <aside className="panel stack reminder" role="status">
          <h2>Time for a water break</h2>
          <p>Pause somewhere shaded when you can.</p>
          <div className="row wrap">
            <button className="btn" onClick={() => setWaterBreakReminder(seconds)}>
              Restart timer
            </button>
            <button className="plain" onClick={() => setWaterBreakReminder(seconds, 300)}>
              Snooze 5 minutes
            </button>
            <button className="plain" onClick={() => setWaterBreakReminder(0)}>
              Stop
            </button>
          </div>
        </aside>
      )}
    </>
  );
}

export function ReminderMenu() {
  const { seconds, due } = useReminder(),
    [open, setOpen] = useState(false),
    [custom, setCustom] = useState(false);
  const interval = useSyncExternalStore(subscribe, previousInterval, () => 1800);
  function setIntervalValue(n: number) {
    remember(n);
    if (seconds && seconds !== n) setWaterBreakReminder(n);
  }
  const trigger = useRef<HTMLButtonElement>(null),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) {
        setOpen(false);
        setCustom(false);
      }
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  function close() {
    setOpen(false);
    setCustom(false);
    trigger.current?.focus();
  }
  return (
    <div
      ref={root}
      className="break-menu"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
          setCustom(false);
        }
      }}
    >
      <button
        ref={trigger}
        className="break-icon"
        aria-label="Water break reminder"
        title="Water break reminder"
        aria-expanded={open}
        data-enabled={!!seconds}
        onClick={() => setOpen(!open)}
      >
        <Droplet size={19} />
      </button>
      {open && (
        <OriginMenu id="break-settings" anchor={trigger}>
          <div className="row between">
            <h2>Water break</h2>
            <button className="icon-button" aria-label="Close reminder" onClick={close}>
              <X size={17} />
            </button>
          </div>
          <label className="row between">
            Enable reminders
            <input
              type="checkbox"
              role="switch"
              checked={!!seconds}
              onChange={() => {
                if (seconds) setIntervalValue(seconds);
                setWaterBreakReminder(seconds ? 0 : interval);
              }}
            />
          </label>
          <label className="field">
            Interval
            <CustomSelect
              value={custom ? -1 : seconds || interval}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCustom(v === -1);
                if (v !== -1) setIntervalValue(v);
              }}
            >
              <option value={10}>10 seconds · Rehearsal</option>
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m * 60}>
                  {m} minutes
                </option>
              ))}
              {!intervals.includes(seconds || interval) && (
                <option value={seconds || interval}>{(seconds || interval) / 60} minutes</option>
              )}
              <option value={-1}>Custom interval</option>
            </CustomSelect>
          </label>
          {custom && (
            <form
              className="interval-form"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(new FormData(e.currentTarget).get("minutes")) * 60;
                if (validInterval(n)) {
                  setIntervalValue(n);
                  setCustom(false);
                }
              }}
            >
              <label className="field">
                Minutes
                <input type="number" name="minutes" min="1" max="1440" required step="1" defaultValue="20" />
              </label>
              <button className="btn">Apply</button>
            </form>
          )}
          <strong role="status">
            {seconds ? "Next reminder · " + new Date(due).toLocaleTimeString() : "Reminders off"}
          </strong>
          <small>Saved on this device. In-app alerts appear while HeatGrid is open and visible.</small>
        </OriginMenu>
      )}
    </div>
  );
}

function dayKey(time: number) {
  const d = new Date(time);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function WaterPage() {
  const { clock } = usePreview();
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  const { goal, days, start, end, alerts } = parse(raw);
  const { seconds, due } = useReminder(),
    interval = useSyncExternalStore(subscribe, previousInterval, () => 1800);
  const [permission, status] = useState("Checking…");
  useEffect(() => {
    const update = () => status("Notification" in window ? Notification.permission : "unsupported");
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);
  const today = ready ? dayKey(clock) : new Date(clock).toISOString().slice(0, 10),
    amount = days[today] ?? 0,
    ratio = Math.min(1, amount / goal);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(clock);
    if (ready) d.setDate(d.getDate() - 6 + i);
    else d.setUTCDate(d.getUTCDate() - 6 + i);
    const key = ready ? dayKey(d.getTime()) : d.toISOString().slice(0, 10);
    return {
      key,
      label: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: ready ? undefined : "UTC" }),
      value: days[key] ?? 0,
    };
  });
  const max = Math.max(goal, ...week.map((d) => d.value));

  function record(n: number) {
    const store = parse(snapshot()),
      key = today;
    save({ days: { ...store.days, [key]: n ? (store.days[key] ?? 0) + n : 0 } });
    notify(n ? n + " ml added" : "Today’s intake reset", "success");
  }
  return (
    <>
      <ScreenHeading section="Daily routine" title="Water Reminder" />
      <div className="water-grid">
        <section className="panel stack">
          <div className="row between wrap">
            <h2>Today’s intake</h2>
            <small>Goal · {goal} ml</small>
          </div>
          <div
            className="intake-ring"
            role="meter"
            aria-label="Daily goal"
            aria-valuemin={0}
            aria-valuemax={goal}
            aria-valuenow={Math.min(amount, goal)}
          >
            <svg viewBox="0 0 120 120" aria-hidden>
              <circle cx="60" cy="60" r="52" />
              <circle
                cx="60"
                cy="60"
                r="52"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - ratio * 100}
              />
            </svg>
            <div aria-live="polite">
              <Droplet size={23} />
              <strong>{amount} ml</strong>
              <span>
                {Math.round(ratio * 100)}% · {Math.max(0, goal - amount)} ml left
              </span>
            </div>
          </div>
          <div className="quick-water">
            {[100, 250, 500].map((n) => (
              <Tap type="button" className="outline" key={n} onClick={() => record(n)}>
                +{n} ml
              </Tap>
            ))}
          </div>
          <form
            className="water-input"
            onSubmit={(e) => {
              e.preventDefault();
              record(Number(new FormData(e.currentTarget).get("amount")));
              e.currentTarget.reset();
            }}
          >
            <label className="field">
              Custom intake (ml)
              <input required name="amount" type="number" min="1" max="10000" placeholder="Enter amount" />
            </label>
            <button className="btn">Add</button>
          </form>
        </section>
        <section className="panel stack">
          <div className="row between">
            <h2>Reminders</h2>
            <button
              type="button"
              className="water-switch"
              role="switch"
              aria-label="Enable reminders"
              aria-checked={!!seconds}
              onClick={() => setWaterBreakReminder(seconds ? 0 : interval)}
            >
              <span />
            </button>
          </div>
          <strong role="status">
            {seconds
              ? allowedNow(parse(raw))
                ? "Next reminder · " + new Date(due).toLocaleTimeString()
                : "Paused outside reminder hours"
              : "Reminders off"}
          </strong>
          <form
            key={[goal, interval, start, end].join("-")}
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget),
                n = Number(data.get("minutes") || (interval === 10 ? 10 / 60 : 0)) * 60;
              if (!validInterval(n)) return;
              save({
                goal: Number(data.get("goal")),
                start: String(data.get("start")),
                end: String(data.get("end")),
              });
              remember(n);
              if (seconds && n !== seconds) setWaterBreakReminder(n);
              notify("Preferences saved", "success");
            }}
          >
            <div className="water-pair">
              <label className="field">
                Daily goal (ml)
                <input name="goal" type="number" min="1" max="20000" required defaultValue={goal} />
              </label>
              <label className="field">
                Interval (min)
                <input
                  type="number"
                  name="minutes"
                  min="1"
                  max="1440"
                  required={interval !== 10}
                  placeholder={interval === 10 ? "10s rehearsal" : undefined}
                  defaultValue={interval === 10 ? "" : interval / 60}
                />
              </label>
              <label className="field">
                Start time
                <input name="start" required type="time" defaultValue={start} />
              </label>
              <label className="field">
                End time
                <input name="end" required type="time" defaultValue={end} />
              </label>
            </div>
            <small>Device time. Matching times allow reminders all day.</small>
            <button className="btn">Save preferences</button>
          </form>
          <div className="row wrap between">
            <strong>Notifications · {permission}</strong>
            <button
              className="plain"
              disabled={["denied", "unsupported", "Checking…"].includes(permission)}
              onClick={async () => {
                try {
                  const p = await Notification.requestPermission();
                  status(p);
                  save({ alerts: p === "granted" && !alerts });
                } catch {
                  status("unsupported");
                }
              }}
            >
              {alerts && permission === "granted" ? "Turn off alerts" : "Enable alerts"}
            </button>
          </div>
          <small>
            Keep HeatGrid open and visible. System alerts depend on browser support and permission. Restart or
            snooze from the in-app prompt.
          </small>
        </section>
        <section className="panel stack">
          <div className="row between">
            <h2>Last seven days</h2>
            <small>Millilitres</small>
          </div>
          <div className="hydration-week">
            {week.map((d) => (
              <div key={d.key} title={d.key}>
                <b>{d.key in days ? d.value : "—"}</b>
                <div>
                  <span style={{ height: (d.value / max) * 100 + "%" }} />
                </div>
                {d.label}
              </div>
            ))}
          </div>
          <small>Only entries on this browser are included. A dash means no entry.</small>
        </section>
        <section className="panel stack">
          <h2>Daily history</h2>
          <div className="water-log">
            {Object.keys(days).length ? (
              Object.entries(days)
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([date, n]) => (
                  <div className="row between" key={date}>
                    <time>{date}</time>
                    <strong>{n} ml</strong>
                  </div>
                ))
            ) : (
              <p>Log your first drink to start your history.</p>
            )}
          </div>
          {amount > 0 && <HoldExit reset label="Reset today’s intake" action={async () => record(0)} />}
          <small>
            Stored on this device, shared across tabs and accounts. Clearing browser data erases this history.
          </small>
        </section>
      </div>
    </>
  );
}
