import assert from "node:assert/strict";
import test from "node:test";

async function loadFixtures() {
  try {
    return await import("../lib/fixtures/development.ts");
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    assert.fail("The Phase 1 development fixture module is missing");
  }
}

test("the public snapshot contains only sanitized approved reports", async () => {
  const { createDevelopmentFixtures } = await loadFixtures();
  const { city } = createDevelopmentFixtures(new Date("2026-12-24T08:00:00Z"));
  assert.deepEqual(city.publicLayers.reports.map(({ status }) => status).sort(), [
    "resolved", "scheduled", "verified", "verified",
  ]);
  for (const report of city.publicLayers.reports) {
    assert.deepEqual(Object.keys(report).sort(), [
      "category", "createdAt", "id", "isDemo", "lat", "lng", "severity", "status", "updatedAt",
    ]);
    assert.equal(report.isDemo, true);
    for (const coordinate of [report.lat, report.lng]) {
      assert.equal(coordinate, Number(coordinate.toFixed(3)));
    }
  }
});

test("public cleanup records expose aggregates and link to approved reports", async () => {
  const { createDevelopmentFixtures } = await loadFixtures();
  const { city } = createDevelopmentFixtures(new Date("2026-12-24T08:00:00Z"));
  const { cleanups, reports } = city.publicLayers;
  assert.equal(cleanups.length, 2);
  for (const event of cleanups) {
    assert.ok(reports.some(({ id }) => id === event.reportId));
    assert.equal(event.isDemo, true);
    assert.ok(event.joinedCount >= 0 && event.joinedCount <= event.capacity);
    assert.deepEqual(Object.keys(event).sort(), [
      "capacity", "endsAt", "id", "isDemo", "joinedCount", "lat", "lng", "reportId",
      "startsAt", "status", "summary", "title", "venue",
    ]);
  }
});

test("preview data exercises station freshness and authorized view shapes", async () => {
  const { createDevelopmentFixtures } = await loadFixtures();
  const { city, operator, admin, relief, planningZones, sessions } =
    createDevelopmentFixtures(new Date("2026-12-24T08:00:00Z"));
  assert.equal(relief.stations.length, 12);
  assert.ok(relief.stations.every(({ isDemo }) => isDemo));
  const ages = relief.stations.map(({ checkedAt }) =>
    checkedAt === null ? null : (Date.parse(relief.asOf) - Date.parse(checkedAt)) / 60_000,
  );
  for (const age of [4, 30, 60, null]) assert.ok(ages.includes(age));
  assert.equal(planningZones.length, 24);
  assert.equal(admin.reports.length, 6);
  assert.ok(city.citizenActivity.reports.some(({ status }) => status === "pending"));
  assert.ok(city.citizenActivity.memberships.some(({ state }) => state === "joined"));
  assert.equal(sessions.guest.status, "guest");
  assert.equal(sessions.operator.profile.stationId, operator.station.id);
});
