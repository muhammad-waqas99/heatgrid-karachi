"use client";

import { Droplet, X } from "lucide-react";
import { OriginMenu } from "./OverviewControls";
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

export function ReminderProvider({ children }: { children: ReactNode }) {
  const { seconds, due } = useReminder();
  const [reached, setReached] = useState(0);
  const visible = Boolean(due && reached === due);

  useEffect(() => {
    if (!due || visible) return;
    function check() {
      if (document.visibilityState === "visible" && Date.now() >= due) setReached(due);
    }
    const timer = setInterval(check, 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [due, visible]);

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

export function ReminderMenu({ sidebar = false }: { sidebar?: boolean } = {}) {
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
      className={sidebar ? "break-menu rail-water" : "break-menu"}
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
        aria-label={sidebar ? "Water Reminder" : "Water break reminder"}
        title="Water break reminder"
        aria-expanded={open}
        data-enabled={!!seconds}
        onClick={() => setOpen(!open)}
      >
        <Droplet size={19} />
        {sidebar && <span>Water Reminder</span>}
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
