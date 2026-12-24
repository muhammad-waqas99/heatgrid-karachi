import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const backend = new URL("../lib/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(backend) && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const sample = {
  id: "10000000-0000-4000-8000-000000000101",
  category: "blocked_drainage",
  severity: "medium",
  description: "  Waste by the public walkway.\n",
  lat: 24.8614,
  lng: 67.0306,
};

test("valid report submissions keep input precision and normalize retry text", async () => {
  const { normalizeReportSubmission } = await import("../lib/validation.ts");
  assert.deepEqual(normalizeReportSubmission(sample), { ...sample, description: "Waste by the public walkway." });
  assert.ok(normalizeReportSubmission({ ...sample, description: "🧹".repeat(500), lat: 24.70, lng: 67.35 }));
});

test("report validation rejects invalid categories, pins, links and text", async () => {
  const { normalizeReportSubmission } = await import("../lib/validation.ts");
  for (const changes of [
    { id: "bad-id" }, { category: "unknown" }, { severity: "emergency" },
    { description: "a".repeat(501) }, { description: " \t\n" }, { description: "text\0text" },
    { lat: 25.2001 }, { lng: 66.8499 }, { lng: NaN }, { lat: Infinity },
    { lat: sample.lng, lng: sample.lat }, { stationId: "bad-id" },
  ]) assert.equal(normalizeReportSubmission({ ...sample, ...changes }), null);
});

test("cleanup creation requires a well-formed public venue, capacity and offset-aware time range", async () => {
  const { normalizeCleanupCreation } = await import("../lib/validation.ts");
  const request = {
    id: "10000000-0000-4000-8000-000000000201",
    reportId: sample.id, expectedReportVersion: 2, title: " Cleanup ", venue: " Public park entrance ",
    lat: 24.861, lng: 67.031, startsAt: "2026-12-25T10:00:00+05:00", endsAt: "2026-12-25T11:00:00+05:00", capacity: 10,
  };
  assert.deepEqual(normalizeCleanupCreation(request), {
    ...request, title: "Cleanup", venue: "Public park entrance",
    startsAt: "2026-12-25T05:00:00.000Z", endsAt: "2026-12-25T06:00:00.000Z",
  });
  for (const changes of [
    { title: " " }, { title: "a".repeat(101) }, { venue: "x".repeat(201) }, { capacity: 0 },
    { capacity: 1.5 }, { startsAt: "2026-12-25T10:00:00" }, { endsAt: request.startsAt },
    { endsAt: "invalid" }, { lat: 25.3 }, { expectedReportVersion: 0 },
  ]) assert.equal(normalizeCleanupCreation({ ...request, ...changes }), null);
});
