"use client";
import { useState } from "react";
import { usePreview } from "./demo/Preview";
import { waterStatus } from "@/lib/engine/stations";
import { Glide } from "./Motion";
import { DataTableDrawer } from "./Disclosure";
import { getSupplySnapshot } from "@/lib/stock";
import { useOperation } from "./useOperation";
import { AlertCircle, Boxes, ChevronRight } from "lucide-react";

export function ActivityTrend() {
  const { issues, clock, live } = usePreview();
  const [range, set] = useState(30);
  const dates = Array.from({ length: range }, (_, i) =>
    new Date(clock + 18000000 - (range - i - 1) * 86400000).toISOString().slice(0, 10),
  );
  const counts = dates.map(
    (day) =>
      issues.filter(
        (i) =>
          (!live || i.version !== undefined) &&
          new Date(Date.parse(i.created) + 18000000).toISOString().startsWith(day),
      ).length,
  );
  const max = Math.max(1, ...counts),
    x = (i: number) => 12 + (396 * i) / (range - 1),
    y = (v: number) => 119 - (100 * v) / max;
  const path = counts.map((n, i) => (i ? "L" : "M") + x(i) + " " + y(n)).join(" ");
  const [hover, highlight] = useState<number>();
  return (
    <section className="panel stack activity-trend">
      <div className="row wrap between">
        <h2>Report intake</h2>
        <Glide selected={String(range)}>
          {[7, 30].map((n) => (
            <button
              key={n}
              aria-pressed={n === range}
              onClick={() => {
                set(n);
                highlight(undefined);
              }}
            >
              {n} days
            </button>
          ))}
        </Glide>
      </div>
      <small aria-live="polite">
        {hover === undefined
          ? counts.reduce((a, b) => a + b, 0) + " submissions · Karachi time"
          : dates[hover] + " · " + counts[hover] + " reports"}
      </small>
      <svg
        viewBox="0 0 420 138"
        role="group"
        aria-label="Reports submitted by day"
        onMouseLeave={() => highlight(undefined)}
      >
        <defs>
          <linearGradient id="intake" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".28" />
            <stop offset="100%" stopColor="currentColor" stopOpacity=".03" />
          </linearGradient>
        </defs>
        {[19, 69, 119].map((v) => (
          <path key={v} d={"M12 " + v + "H408"} stroke="var(--line)" strokeDasharray="4 4" />
        ))}
        <path d={path + " L408 119 H12Z"} fill="url(#intake)" />
        <path
          className="trend-path"
          key={range}
          pathLength={1}
          d={path}
          stroke="currentColor"
          strokeWidth="2.5"
          fill="none"
        />
        {counts.map((n, i) => (
          <g
            key={dates[i]}
            tabIndex={0}
            role="img"
            aria-label={dates[i] + ": " + n + " reports"}
            onFocus={() => highlight(i)}
            onBlur={() => highlight(undefined)}
            onMouseEnter={() => highlight(i)}
          >
            <circle cx={x(i)} cy={y(n)} r={hover === i ? 5 : 3} fill="currentColor" />
            <rect x={x(i) - 7} y="10" width="14" height="118" fill="transparent" />
          </g>
        ))}
      </svg>
      <div className="row between">
        <small>{dates[0]}</small>
        <small>{dates.at(-1)}</small>
      </div>
      <DataTableDrawer title="Daily submissions">
        <table>
          <tbody>
            {dates.map((d, i) => (
              <tr key={d}>
                <th>{d}</th>
                <td>{counts[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableDrawer>
    </section>
  );
}
function StockAlerts({ open }: { open: () => void }) {
  const { data, error } = useOperation(getSupplySnapshot);
  return (
    <button className="ops-action" onClick={open}>
      <Boxes size={17} />
      <span>
        Low stock
        <small>
          {error
            ? "Stock unavailable"
            : data
              ? data.inventory.filter((s) => s.qty <= s.lowQty).length + " items at or below threshold"
              : "Checking stock…"}
        </small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}
export function Attention({ station, stock }: { station: (id: string) => void; stock: () => void }) {
  const { camps, live } = usePreview();
  const alerts = camps.filter((c) => waterStatus(c) !== "Available");
  return (
    <section className="panel stack">
      <h2>Needs attention</h2>
      {live && <StockAlerts open={stock} />}
      <div className="ops-feed">
        {alerts.map((c) => (
          <button className="ops-action" key={c.id} onClick={() => station(c.id)}>
            <AlertCircle size={17} />
            <span>
              {c.name}
              <small>
                {c.area} · {waterStatus(c)}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!alerts.length && <p>All listed stations have confirmed water.</p>}
      </div>
    </section>
  );
}
