"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const ReminderContext = createContext<{
  seconds: number;
  schedule: (seconds: number) => void;
} | null>(null);

export function ReminderProvider({ children }: { children: ReactNode }) {
  const [seconds, setSeconds] = useState(0);
  const [due, setDue] = useState(0);
  const [visible, setVisible] = useState(false);

  function schedule(interval: number) {
    setSeconds(interval);
    setDue(interval ? Date.now() + interval * 1000 : 0);
    setVisible(false);
  }
  useEffect(() => {
    if (!due || visible) return;
    function check() {
      if (document.visibilityState === "visible" && Date.now() >= due) setVisible(true);
    }
    const timer = setInterval(check, 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [due, visible]);
  return (
    <ReminderContext.Provider value={{ seconds, schedule }}>
      {children}
      {visible && (
        <aside className="panel stack reminder" role="status">
          <h2>Time for a water break</h2>
          <p>Pause somewhere shaded when you can.</p>
          <div className="row">
            <button className="btn" onClick={() => schedule(seconds)}>
              Restart timer
            </button>
            <button className="plain" onClick={() => schedule(0)}>
              Stop
            </button>
          </div>
        </aside>
      )}
    </ReminderContext.Provider>
  );
}

export function ReminderControls() {
  const context = useContext(ReminderContext);
  if (!context) throw new Error("ReminderProvider is required");
  const { seconds, schedule } = context;
  return (
    <label className="field">
      Water break reminder
      <select value={seconds} onChange={(e) => schedule(Number(e.target.value))}>
        <option value={0}>Off</option>
        <option value={900}>15 minutes</option>
        <option value={1800}>30 minutes</option>
        <option value={10}>10 seconds · Rehearsal</option>
      </select>
      <small>Works while this tab is open and visible.</small>
    </label>
  );
}
