// Real route + Supabase SDK. Local responses replace the remote Auth, REST and Storage services.
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/lib/"))
      return { url: new URL("../" + spec.slice(2) + ".ts", import.meta.url).href, shortCircuit: true };
    if (spec === "./types" && ctx.parentURL.endsWith("/validation.ts")) return next("./types.ts", ctx);
    return next(spec, ctx);
  },
});
const { POST, GET } = await import("../app/api/evidence/route.ts");
hooks.deregister();
test("evidence endpoint checks access, strips images, retries and cleans up failures", async (t) => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://local.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-browser",
    SUPABASE_SERVICE_ROLE_KEY: "test-server",
    CRON_SECRET: "test-only",
  };
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const user = crypto.randomUUID(),
    report = crypto.randomUUID(),
    id = crypto.randomUUID();
  const url = "http://localhost/api/evidence?report=" + report + "&id=" + id;
  const photo = await sharp({ create: { width: 20, height: 20, channels: 3, background: "blue" } })
    .png()
    .toBuffer();
  function send(body = photo, token = "owner", extra = "") {
    return POST(
      new Request(url + extra, {
        method: "POST",
        body,
        headers: {
          "content-type": "image/png",
          "content-length": String(body.length),
          authorization: "Bearer " + token,
        },
      }),
    );
  }
  let attached = [],
    uploads = 0,
    removed = 0,
    conflict = true,
    bytes;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const path = new URL(input).pathname,
      h = new Headers(init.headers);
    calls.push([path, h.get("authorization")]);
    if (path === "/auth/v1/user") return Response.json({ id: user });
    if (path === "/rest/v1/waste_reports")
      return Response.json(
        h.get("authorization") === "Bearer owner" ? [{ reporter_id: user, status: "pending" }] : [],
      );
    if (path === "/rest/v1/report_evidence") return Response.json(attached);
    if (path === "/rest/v1/rpc/civic_act") {
      if (h.get("authorization") !== "Bearer owner")
        return Response.json({ code: "42501", message: "Not assigned" }, { status: 403 });
      const { cmd, payload } = JSON.parse(init.body);
      assert.equal(payload.photo, "Completion");
      assert.equal(payload.revision, 4);
      if (cmd === "Attach") assert.match(payload.path, /^civic\/[a-f0-9-]+\.jpg$/);
      return Response.json(report);
    }
    if (path === "/rest/v1/rpc/attach_evidence") {
      if (conflict) return Response.json({ code: "PT409", message: "conflict" }, { status: 409 });
      const row = JSON.parse(init.body);
      attached = [row];
      return Response.json(row);
    }
    if (path.startsWith("/storage/v1/object/")) {
      if (init.method === "DELETE") {
        removed++;
        return Response.json([]);
      }
      if (path.includes("/civic/"))
        assert.deepEqual(JSON.parse(Buffer.from(h.get("x-metadata"), "base64").toString()), {
          actor: user,
          job: report,
          kind: "Completion",
          revision: 4,
        });
      bytes = init.body;
      uploads++;
      return Response.json({ Key: path });
    }
    return Response.json({}, { status: 500 });
  });
  assert.equal((await GET(new Request(url))).status, 401);
  assert.equal((await POST(new Request(url))).status, 401);
  assert.equal((await send(photo, "other")).status, 403);
  assert.equal((await send(Buffer.from("wrong"))).status, 415);
  assert.equal(uploads, 0);
  assert.equal((await send()).status, 409);
  assert.equal(removed, 1);
  conflict = false;
  assert.equal((await send()).status, 200);
  assert.equal((await sharp(bytes).metadata()).format, "jpeg");
  assert.equal((await send()).status, 200);
  assert.equal(uploads, 2);
  assert.equal(attached[0].storage_path, user + "/" + report + "/" + id + ".jpg");
  const civic = "&civic=Completion&revision=4";
  assert.equal((await send(photo, "other", civic)).status, 403);
  assert.equal((await send(photo, "owner", "&event=" + id)).status, 409);
  assert.equal((await send(Buffer.from("bad"), "owner", civic)).status, 415);
  assert.equal(uploads, 2);
  assert.equal((await send(photo, "owner", civic)).status, 200);
  assert.equal(uploads, 3);
  assert.equal(calls.filter(([p]) => p.endsWith("/rpc/civic_act")).length, 4);
  assert.ok(calls.filter(([p]) => p.startsWith("/rest/")).every(([, auth]) => auth !== "Bearer test-server"));
});
