import assert from "node:assert/strict";
import test from "node:test";

const userId = "10000000-0000-4000-8000-000000000901";
const stationId = "10000000-0000-4000-8000-000000000001";

async function getParser() {
  try {
    return (await import("../lib/session-profile.ts")).parseSessionProfile;
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    assert.fail("The session profile parser is missing");
  }
}

test("session profile requires the authenticated identity and an allowed role assignment", async () => {
  const parseProfile = await getParser();
  for (const row of [
    null,
    { user_id: "another-user", role: "admin", station_id: null },
    { user_id: userId, role: "rider", station_id: null },
    { user_id: userId, role: "volunteer", station_id: null },
    { user_id: userId, role: "operator", station_id: null },
    { user_id: userId, role: "admin", station_id: stationId },
    { user_id: userId, role: "citizen", station_id: stationId },
  ]) assert.equal(parseProfile(row, userId), null);
});

test("all three assigned Supabase roles map to the frontend profile shape", async () => {
  const parseProfile = await getParser();
  for (const role of ["citizen", "admin", "operator"]) {
    const assignedStation = role === "operator" ? stationId : null;
    assert.deepEqual(
      parseProfile({ user_id: userId, role, station_id: assignedStation }, userId),
      { userId, role, stationId: assignedStation },
    );
  }
});
