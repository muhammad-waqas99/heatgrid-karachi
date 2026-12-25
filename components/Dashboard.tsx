"use client";

import { type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Tally, Handoff } from "./OverviewControls";
import { Count } from "./Motion";
import { type Station } from "./demo/fixtures";

export function Metric({
  icon: Icon,
  label,
  value,
  detail,
  tone,
  animated,
  loading,
}: {
  animated?: boolean;
  loading?: boolean;
  icon: LucideIcon;
  label: string;
  value?: number;
  detail: string;
  tone: "blue" | "teal" | "rust" | "purple";
}) {
  return (
    <article className={"metric tone-" + tone}>
      <Handoff kind="stat" loading={Boolean(loading && value === undefined)}>
        <span className="metric-icon">
          <Icon size={21} />
        </span>
        <div>
          <h2>{label}</h2>
          <strong>
            {value === undefined ? "—" : animated ? <Tally value={value} /> : <Count value={value} />}
          </strong>
          <small>{value === undefined ? "Awaiting data" : detail}</small>
        </div>
      </Handoff>
    </article>
  );
}

export function RecordTable({
  columns,
  children,
  label,
}: {
  columns: string[];
  children: ReactNode;
  label: string;
}) {
  return (
    <div className="table-wrap">
      <table className="record-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function StationChart({ camps, onStatus }: { camps: Station[]; onStatus?: (status: string) => void }) {
  const groups = [
    { label: "Open", status: "open", color: "var(--chart-teal)" },
    { label: "Temporary", status: "temporary", color: "var(--chart-gold)" },
    { label: "Closed", status: "closed", color: "var(--chart-rust)" },
    { label: "Unconfirmed", status: "unconfirmed", color: "var(--chart-grey)" },
  ].map((group) => ({ ...group, count: camps.filter((camp) => camp.state === group.status).length }));
  const total = camps.length;
  let start = 0;
  const segments = groups
    .filter(({ count }) => count)
    .map(({ color, count }) => {
      const end = start + (360 * count) / total;
      const gap = Math.min(2, (end - start) / 10);
      const segment =
        color + " " + start + "deg " + (end - gap) + "deg, transparent " + (end - gap) + "deg " + end + "deg";
      start = end;
      return segment;
    });

  return (
    <figure className="station-chart panel">
      <figcaption>Station status</figcaption>
      {!total ? (
        <p>No station records to compare.</p>
      ) : (
        <div className="chart-content">
          <div
            className="status-ring"
            style={{ background: "conic-gradient(" + segments.join(",") + ")" }}
            aria-hidden
          >
            <div>
              <strong>{total}</strong>
              <small>Stations</small>
            </div>
          </div>
          <ul>
            {groups.map(({ count, label, color }) => (
              <li
                key={label}
                className="bar-row"
                tabIndex={0}
                data-tip={
                  label +
                  " · " +
                  count +
                  " of " +
                  total +
                  " stations (" +
                  Math.round((count / total) * 100) +
                  "%)"
                }
              >
                <i style={{ background: color }} />
                {onStatus ? (
                  <button
                    className="plain"
                    onClick={() => onStatus(groups.find((g) => g.label === label)!.status)}
                  >
                    {label}
                  </button>
                ) : (
                  label
                )}
                <b>{count}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      <small>Last reported status across Karachi. Check freshness before visiting.</small>
    </figure>
  );
}
