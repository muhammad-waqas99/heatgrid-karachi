"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

const storageKey = "heatgrid-water-break";
const intervals = [0, 10, 900, 1800, 2700, 3600];
let fallback = "";

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(storageKey, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(storageKey, update);
  };
}

function readReminder() {
  try { return localStorage.getItem(storageKey) ?? fallback; } catch { return fallback; }
}

function useReminder() {
  const saved = useSyncExternalStore(subscribe, readReminder, () => "");
  const [seconds, due] = saved.split(":").map(Number);
  return intervals.includes(seconds) && Number.isFinite(due) ? { seconds, due } : { seconds: 0, due: 0 };
}

export function setWaterBreakReminder(seconds: number, delay = seconds) {
  if (!intervals.includes(seconds)) return;
  fallback = `${seconds}:${seconds ? Date.now() + delay * 1000 : 0}`;
  try { localStorage.setItem(storageKey, fallback); } catch {}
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
            <button className="btn" onClick={() => setWaterBreakReminder(seconds)}>Restart timer</button>
            <button className="plain" onClick={() => setWaterBreakReminder(seconds, 300)}>Snooze 5 minutes</button>
            <button className="plain" onClick={() => setWaterBreakReminder(0)}>Stop</button>
          </div>
        </aside>
      )}
    </>
  );
}

export function ReminderControls() {
  const { seconds } = useReminder();
  return (
    <label className="field">
      Water break reminder
      <select value={seconds} onChange={(e) => setWaterBreakReminder(Number(e.target.value))}>
        <option value={0}>Off</option>
        <option value={10}>10 seconds · Rehearsal</option>
        {[15, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes * 60}>{minutes} minutes</option>)}
      </select>
      <small>Saved on this device. The reminder appears while the app is open and visible.</small>
    </label>
  );
}
