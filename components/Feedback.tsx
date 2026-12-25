"use client";
import { useEffect, useState, useEffectEvent } from "react";
import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
type Notice = { id: number; text: string; tone: "error" | "success" | "warning" | "info" };
let serial = 0;
export function notify(text: string, tone: Notice["tone"] = "info") {
  window.dispatchEvent(new CustomEvent<Notice>("heatgrid-notice", { detail: { id: ++serial, text, tone } }));
}
export function ToastStack() {
  const [queue, setQueue] = useState<Notice[]>([]);
  useEffect(() => {
    function show(event: Event) {
      const msg = (event as CustomEvent<Notice>).detail;
      setQueue((old) => [...old.filter((m) => m.text !== msg.text), msg].slice(-4));
    }
    window.addEventListener("heatgrid-notice", show);
    return () => window.removeEventListener("heatgrid-notice", show);
  }, []);
  return (
    <div className="notice-stack">
      {queue.map((item) => (
        <NoticeCard
          key={item.id}
          item={item}
          close={() => setQueue((q) => q.filter((n) => n.id !== item.id))}
        />
      ))}
    </div>
  );
}
function NoticeCard({ item, close }: { item: Notice; close: () => void }) {
  const [paused, pause] = useState(false);
  const dismiss = useEffectEvent(close);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dismiss(), item.tone === "error" ? 8000 : 5000);
    return () => clearTimeout(timer);
  }, [paused, item.tone]);
  const Icon = item.tone === "success" ? CircleCheck : item.tone === "info" ? Info : TriangleAlert;
  return (
    <div
      data-tone={item.tone}
      onPointerEnter={() => pause(true)}
      onPointerLeave={() => pause(false)}
      onFocus={() => pause(true)}
      onBlur={() => pause(false)}
    >
      <Icon size={19} />
      <span role={item.tone === "error" ? "alert" : "status"}>{item.text}</span>
      <button aria-label="Dismiss notification" type="button" onClick={close}>
        <X size={16} />
      </button>
    </div>
  );
}
