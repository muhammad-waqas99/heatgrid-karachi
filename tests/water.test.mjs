import test from "node:test";
import assert from "node:assert/strict";
import { rankWater, waterStatus, stationTotals } from "../lib/engine/stations.ts";
import { createDevelopmentFixtures } from "../lib/fixtures/development.ts";

const now = new Date("2026-01-01T09:00:00Z");
const stations = createDevelopmentFixtures(now).relief.stations.map((s) => ({
  ...s,
  shade: s.shade === true || s.cooling === true ? true : (s.shade ?? s.cooling),
  open: s.status === "open",
  state: s.status,
  age: s.checkedAt ? (+now - Date.parse(s.checkedAt)) / 60000 : null,
}));
test("HG-01: rank before slicing and re-evaluate availability on refresh", () => {
  const rows = stations.map((camp, i) => ({ camp, distanceM: camp.state === "closed" ? 0 : 100 + i }));
  const { confirmed, other } = rankWater(rows);
  assert.equal(confirmed.length, 3);
  assert.equal(waterStatus(other[0].camp), "Closed");
  const changed = { ...confirmed[0].camp, open: false, state: "closed" };
  assert.ok(
    !rankWater(rows.map((r) => (r === confirmed[0] ? { ...r, camp: changed } : r))).confirmed.some(
      (r) => r.camp.id === changed.id,
    ),
  );
  assert.equal(rankWater(other).confirmed.length, 0);
  assert.equal(rankWater([]).confirmed.length, 0);
});
test("Water checks do not confuse shade with water or stale with unknown", () => {
  const base = { open: true, state: "open", water: true, shade: true, age: 0 };
  for (const [update, reason] of [
    [{ water: false }, "No water"],
    [{ water: null }, "Water unknown"],
    [{ age: 119 }, "Available"],
    [{ age: 120 }, "Check first"],
    [{ age: 240 }, "Stale check"],
    [{ age: null }, "Check time unknown"],
    [{ state: "temporary" }, "Temporary closure"],
    [{ syncStale: true }, "Stale check"],
  ])
    assert.equal(waterStatus({ ...base, ...update }), reason);
});
test("Dashboard totals deduplicate shared stations and preserve multi-service counts", () => {
  const { camps, water, shade } = stationTotals([...stations, ...stations]);
  assert.deepEqual(
    [camps.length, camps.filter((c) => c.water).length, camps.filter((c) => c.shade).length, water, shade],
    [12, 8, 8, 7, 7],
  );
  assert.deepEqual(
    ["open", "temporary", "closed", "unconfirmed"].map((k) => camps.filter((c) => c.state === k).length),
    [9, 1, 1, 1],
  );
});
