"use client";
import { freshMinutes, staleMinutes } from "@/lib/engine/stations";
import { DataTableDrawer } from "./Disclosure";

import { useRef } from "react";
import { usePreview } from "./demo/Preview";
import { categories, type Cleanup, type Report, type Station } from "./demo/fixtures";
import { stationTotals } from "@/lib/engine/stations";
import { Count, usePlot } from "./Motion";

type Row = [label: string, value: number, tone?: string];

function Bars({ title, rows, unit, total }: { title: string; rows: Row[]; unit: string; total: number }) {
  const labelUnit = total === 1 ? unit.slice(0, -1) : unit;
  const ref = useRef<HTMLElement>(null);
  usePlot(ref, JSON.stringify(rows));
  return (
    <figure className="plot" ref={ref}>
      <figcaption>
        {title}
        <small>
          {total} {labelUnit}
        </small>
      </figcaption>
      {total > 0 && title.startsWith("My ") && (
        <div
          className="activity-ring"
          aria-hidden
          style={{
            background:
              "conic-gradient(" +
              rows
                .map(([, v, tone], i) => {
                  const start = rows.slice(0, i).reduce((a, r) => a + r[1], 0);
                  return (
                    "var(--chart-" +
                    tone +
                    ") " +
                    (start / total) * 100 +
                    "% " +
                    ((start + v) / total) * 100 +
                    "%"
                  );
                })
                .join(",") +
              ")",
          }}
        >
          <b>{total}</b>
        </div>
      )}
      {total > 0 && title === "Review status" && (
        <div className="proportions" aria-hidden>
          {rows.map(([label, value, tone]) => (
            <span
              key={label}
              style={{
                width: (value / total) * 100 + "%",
                background: "var(--chart-" + (tone === "blue" ? "water" : tone) + ",var(--brand))",
              }}
            />
          ))}
        </div>
      )}
      {total > 0 && title === "Reported severity" ? (
        <div className="columns-chart">
          {rows.map(([label, value, tone]) => (
            <div
              tabIndex={0}
              role="img"
              aria-label={label + " severity, " + value + " of " + total}
              title={label + " · " + value + " / " + total}
              key={label}
            >
              <strong>{value}</strong>
              <span
                style={{
                  height: (value / total) * 100,
                  background: "var(--chart-" + tone + ",var(--brand))",
                }}
              />
              <small>{label}</small>
            </div>
          ))}
        </div>
      ) : !total ? (
        <p>No {unit} to display.</p>
      ) : (
        rows.map(([label, value, tone]) => {
          const percent = Math.round((100 * value) / total);
          const description =
            label + " · " + value + " of " + total + " " + labelUnit + " (" + percent + "%)";
          return (
            <div
              className="bar-row"
              key={label}
              tabIndex={0}
              role="img"
              aria-label={description}
              data-tip={description}
            >
              <div className="row between">
                <span>{label}</span>
                <b>
                  <Count value={value} />
                </b>
              </div>
              <div className="track">
                <div className={"measure " + (tone ?? "")} style={{ width: percent + "%" }} />
              </div>
            </div>
          );
        })
      )}
      {total > 0 && (
        <DataTableDrawer title={title}>
          <table>
            <caption>
              {title} · {unit}
            </caption>
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>
                    {value} / {total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTableDrawer>
      )}
    </figure>
  );
}

export function Capacity({ event }: { event: Cleanup }) {
  return (
    <Bars
      title="Volunteer registration"
      rows={[["Joined", event.count, "purple"]]}
      unit="places"
      total={event.capacity}
    />
  );
}

export function Resources({ camps }: { camps: Station[] }) {
  const totals = stationTotals(camps);
  return (
    <Bars
      title="Confirmed availability"
      unit="stations"
      total={totals.camps.length}
      rows={[
        ["Drinking water", totals.water],
        ["Shade or cooling", totals.shade, "teal"],
      ]}
    />
  );
}

export function Analytics({
  tab,
  reports,
  stations,
  cleanups,
}: {
  tab: string;
  reports?: Report[];
  stations?: Station[];
  cleanups?: Cleanup[];
}) {
  const { camps: allCamps, issues: all, events: allEvents, live } = usePreview();
  const events = cleanups ?? allEvents;
  const camps = stations ?? allCamps;
  const issues = reports ?? all.filter((i) => !live || i.version !== undefined);
  if (tab === "Reports")
    return (
      <>
        <Bars
          title="Review status"
          unit="reports"
          total={issues.length}
          rows={["Pending", "Verified", "Scheduled", "Resolved", "Rejected"].map((name, index) => [
            name,
            issues.filter((item) => item.status === name).length,
            ["gold", "blue", "purple", "teal", "rust"][index],
          ])}
        />
        <Bars
          title="Reported severity"
          unit="reports"
          total={issues.length}
          rows={["Low", "Medium", "High"].map((name, index) => [
            name,
            issues.filter((item) => item.severity === name).length,
            ["blue", "gold", "rust"][index],
          ])}
        />
        <Bars
          title="By category"
          unit="reports"
          total={issues.length}
          rows={categories.map((name) => [name, issues.filter((item) => item.name === name).length])}
        />
      </>
    );
  if (tab === "Cleanups") {
    const scheduled = events.filter((item) => item.status === "Scheduled");
    const total = scheduled.reduce((sum, item) => sum + item.capacity, 0);
    const joined = scheduled.reduce((sum, item) => sum + item.count, 0);
    return (
      <>
        <Bars
          title="Event status"
          unit="events"
          total={events.length}
          rows={["Scheduled", "Completed", "Cancelled"].map((name, index) => [
            name,
            events.filter((item) => item.status === name).length,
            ["purple", "teal", "grey"][index],
          ])}
        />
        <Bars
          title="Scheduled participation"
          unit="places"
          total={total}
          rows={[
            ["Registered", joined, "purple"],
            ["Available", total - joined, "grey"],
          ]}
        />
      </>
    );
  }
  return (
    <>
      <Resources camps={camps} />
      <Bars
        title="Station status"
        unit="stations"
        total={camps.length}
        rows={["open", "temporary", "closed", "unconfirmed"].map((name, index) => [
          name,
          camps.filter((item) => item.state === name).length,
          ["blue", "gold", "rust", "grey"][index],
        ])}
      />
      <Bars
        title="Last confirmation"
        unit="stations"
        total={camps.length}
        rows={[
          [
            "Under " + freshMinutes + " min",
            camps.filter((c) => c.age !== null && c.age < freshMinutes).length,
            "teal",
          ],
          [
            freshMinutes + "–" + (staleMinutes - 1) + " min",
            camps.filter((c) => c.age !== null && c.age >= freshMinutes && c.age < staleMinutes).length,
            "gold",
          ],
          [
            staleMinutes + " min or more",
            camps.filter((c) => c.age !== null && c.age >= staleMinutes).length,
            "rust",
          ],
          ["Unknown", camps.filter((c) => c.age === null).length, "grey"],
        ]}
      />
    </>
  );
}

export function CitizenCharts({ reports, joined }: { reports: Report[]; joined: Cleanup[] }) {
  return (
    <>
      <Bars
        title="My report status"
        total={reports.length}
        unit="reports"
        rows={[
          ["Pending", reports.filter((item) => item.status === "Pending").length, "gold"],
          [
            "Verified or scheduled",
            reports.filter((item) => item.status === "Verified" || item.status === "Scheduled").length,
            "blue",
          ],
          ["Resolved", reports.filter((item) => item.status === "Resolved").length, "teal"],
          ["Rejected", reports.filter((item) => item.status === "Rejected").length, "rust"],
        ]}
      />
      <Bars
        title="My cleanup registrations"
        total={joined.length}
        unit="events"
        rows={[
          ["Scheduled", joined.filter((item) => item.status === "Scheduled").length, "purple"],
          ["Completed", joined.filter((item) => item.status === "Completed").length, "teal"],
          ["Cancelled", joined.filter((item) => item.status === "Cancelled").length, "grey"],
        ]}
      />
    </>
  );
}
