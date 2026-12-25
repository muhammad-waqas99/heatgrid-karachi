import type { Station } from "../../components/demo/fixtures";

export function waterStatus(c: Station) {
  if (c.state === "temporary") return "Temporary closure";
  if (c.state === "unconfirmed") return "Unconfirmed status";
  if (!c.open || c.state !== "open") return "Closed";
  if (!c.water) return c.water === false ? "No water" : "Water unknown";
  if (c.age === null || c.age < 0) return "Check time unknown";
  if (c.syncStale || c.age >= 60) return "Stale check";
  return c.age >= 30 ? "Check first" : "Available";
}

export function rankWater<T extends { camp: Station; distanceM?: number }>(rows: T[]) {
  const ordered = [...rows].sort(
    (a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0) || a.camp.id.localeCompare(b.camp.id),
  );
  return {
    confirmed: ordered.filter((r) => waterStatus(r.camp) === "Available").slice(0, 3),
    other: ordered.filter((r) => waterStatus(r.camp) !== "Available"),
  };
}

export function stationTotals(records: Station[]) {
  const camps = [...new Map(records.map((c) => [c.id, c])).values()];
  const fresh = camps.filter(
    (c) => c.state === "open" && c.open && !c.syncStale && c.age !== null && c.age >= 0 && c.age < 30,
  );
  return { camps, water: fresh.filter((c) => c.water).length, shade: fresh.filter((c) => c.shade).length };
}
