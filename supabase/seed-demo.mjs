import assert from "node:assert/strict";

const env = process.env;
const host = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert.ok(host && key, "Configure the public Supabase URL and publishable key");
async function request(path, token, input) {
  const response = await fetch(host + path, {
    method: input ? "POST" : "GET",
    headers: { apikey: key, ...(token && { Authorization: "Bearer " + token }), ...(input && { "Content-Type": "application/json" }) },
    body: input ? JSON.stringify(input) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  assert.ok(response.ok, "Demo request failed: " + response.status + " " + (result?.code ?? result?.error_code ?? ""));
  return result;
}
const rpc = async (name, token, input) => {
  const result = await request("/rest/v1/rpc/" + name, token, input);
  return Array.isArray(result) ? result[0] : result;
};
async function login(email, password) {
  assert.ok(email && password, "Provide local demo citizen and admin credentials");
  return (await request("/auth/v1/token?grant_type=password", null, { email, password })).access_token;
}
const [citizen, admin] = await Promise.all([
  login(env.HEATGRID_CITIZEN2_EMAIL, env.HEATGRID_CITIZEN2_PASSWORD),
  login(env.HEATGRID_ADMIN_EMAIL ?? "admin@gmail.com", env.HEATGRID_ADMIN_PASSWORD ?? env.HEATGRID_QA_PASSWORD),
]);
const places = [
  ["Saddar market", 24.8622, 67.0302, "public_space_cleanliness", "low"],
  ["Frere Hall walkway", 24.8473, 67.0332, "garbage_accumulation", "medium"],
  ["Garden public park", 24.8842, 67.0173, "public_space_cleanliness", "low"],
  ["Bahadurabad public pavement", 24.8822, 67.0663, "illegal_dumping", "medium"],
  ["Tariq Road public lane", 24.8682, 67.0582, "blocked_drainage", "high"],
  ["Boat Basin public walkway", 24.8263, 67.0212, "public_space_cleanliness", "low"],
  ["Numaish public crossing", 24.8742, 67.0242, "garbage_accumulation", "medium"],
  ["Empress Market entrance", 24.8624, 67.0313, "water_station_hygiene", "low"],
];
for (const [index, [place, lat, lng, category, severity]] of places.entries()) {
  const id = "b2000000-0000-4000-8000-" + String(index + 1).padStart(12, "0");
  const existing = await request("/rest/v1/waste_reports?id=eq." + id + "&select=id,status,version", citizen);
  let report = existing[0] ?? await rpc("submit_report", citizen, {
    id, category, severity, lat, lng,
    description: "[Demo] Simulated cleanliness issue at " + place + ". Public area selected for the HeatGrid demonstration.",
  });
  if (index >= 6) continue;
  if (report.status === "pending") report = await rpc("review_report", admin, { id, expected_version: report.version, action: "verify" });
  if (index >= 4) continue;
  const eventId = "b2000000-0000-4000-8000-" + String(index + 101).padStart(12, "0");
  const events = await request("/rest/v1/cleanup_events?id=eq." + eventId + "&select=id", admin);
  if (events.length) continue;
  const starts = new Date();
  starts.setUTCDate(starts.getUTCDate() + index + 1);
  starts.setUTCHours(2, 0, 0, 0);
  await rpc("create_cleanup", admin, {
    id: eventId, report_id: id, expected_report_version: report.version,
    title: "[Demo] " + place + " community cleanup",
    venue: "Public meeting point at " + place, lat, lng,
    starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + 7200000).toISOString(),
    capacity: [12, 20, 15, 25][index],
  });
}
const layers = await rpc("get_city_layers", null, {});
assert.equal(layers.cleanups.filter((e) => e.id.startsWith("b2000000")).length, 4);
assert.equal(layers.reports.filter((r) => r.id.startsWith("b2000000")).length, 6);
console.log("Verified demo data: 8 reports (4 scheduled, 2 verified, 2 private pending), 4 future cleanups.");
