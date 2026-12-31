// Opt in via HEATGRID_CIVIC_BROWSER=1 in verify.mjs. Use an isolated Next dev
// instance on 3006 with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54339
// and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local_test.
// Playwright supplies local sessions & transport. All workflow decisions run in PostgreSQL.
import { createRequire } from "node:module";
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
export async function testBrowser(db) {
  const seed = await readFile(new URL("./civic.sql", import.meta.url), "utf8");
  await db.exec(seed.split("select pg_temp.act(3,'Request information'")[0]);
  const browser = await chromium.launch(
    process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  const app = "http://127.0.0.1:3006",
    api = "http://127.0.0.1:54339";
  const errors = [];
  // Storage transport is isolated: store only sanitized test images, and require
  // the reader's SELECT policy on storage.objects before serving each image.
  const { sanitizeImage } = await import("../../lib/server/image.ts");
  const images = new Map();
  const upload = async (user, route) => {
    const req = route.request(),
      q = new URL(req.url()).searchParams;
    const job = q.get("report"),
      kind = q.get("civic"),
      revision = Number(q.get("revision"));
    const path = "civic/" + crypto.randomUUID() + ".jpg";
    const payload = { id: job, revision, photo: kind, path };
    await db.query("select pg_temp.who($1)", [user]);
    await db.query("select public.civic_act('Photo check',$1::jsonb)", [JSON.stringify(payload)]);
    const bytes = await sanitizeImage(req.postDataBuffer(), req.headers()["content-type"]);
    await db.exec("reset role");
    await db.query(
      "insert into storage.objects(bucket_id,name,metadata,user_metadata) values('heatgrid-evidence',$1,$2,$3)",
      [
        path,
        JSON.stringify({ size: bytes.length, mimetype: "image/jpeg" }),
        JSON.stringify({ actor: id(user), job, kind, revision }),
      ],
    );
    await db.exec("set local role authenticated");
    await db.query("select public.civic_act('Attach',$1::jsonb)", [JSON.stringify(payload)]);
    images.set(path, bytes);
    await route.fulfill({ json: { saved: true } });
  };
  let chain = Promise.resolve();
  const id = (n) => "97000000-0000-4000-8000-" + String(n).padStart(12, "0");
  async function query(user, route) {
    const r = route.request(),
      url = new URL(r.url()),
      path = url.pathname.split("/").pop(),
      body = r.postDataJSON();
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204 });
    if (!url.pathname.includes("/storage/") && r.headers().apikey !== "sb_publishable_local_test")
      throw Error("Use isolated local configuration");
    const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
    await rows("select pg_temp.who($1)", [user]);
    if (url.pathname.startsWith("/storage/v1/object/sign/")) {
      const file = "civic/" + path;
      assert.equal((await rows("select name from storage.objects where name=$1", [file])).length, 1);
      if (r.method() === "POST")
        return route.fulfill({ json: { signedURL: "/object/sign/heatgrid-evidence/" + file } });
      return route.fulfill({ contentType: "image/jpeg", body: images.get(file) });
    }
    let result = [];
    if (path === "signup") {
      assert.equal(body.data.heatgrid_signup, "citizen");
      assert.equal(body.data.role, undefined);
      return route.fulfill({ json: { id: id(7), email: body.email } });
    }
    if (path === "set_participation")
      result = (await rows("select * from public.set_participation($1,$2)", [body.event_id, body.action]))[0];

    if (path === "user") result = { id: id(user) };
    if (path === "profiles")
      result = await rows("select user_id,role,station_id from profiles where user_id=auth.uid()");
    if (path === "waste_reports") result = await rows("select * from waste_reports");
    if (path === "cleanup_events") result = await rows("select * from cleanup_events");
    if (path === "cleanup_participants")
      result = await rows("select * from cleanup_participants where user_id=auth.uid()");
    if (path === "stations") result = await rows("select * from stations");
    if (path === "get_city_layers") result = (await rows("select public.get_city_layers() as val"))[0].val;
    if (path === "civic_view") result = (await rows("select public.civic_view() as val"))[0].val;
    if (path === "civic_act")
      result = (
        await rows("select public.civic_act($1,$2::jsonb) as val", [body.cmd, JSON.stringify(body.payload)])
      )[0].val;
    await route.fulfill({ json: result });
  }
  await mkdir("test-results", { recursive: true });
  let page;
  async function open(user, path, width = 1440) {
    if (page) await page.close();
    page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(16000);
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const photo = url.origin === app && url.pathname === "/api/evidence";
      if (url.origin === app && !photo) return route.continue();
      if (!photo && url.origin !== api) return route.abort();
      chain = chain
        .then(() => (photo ? upload(user, route) : query(user, route)))
        .catch(async (err) => {
          errors.push(err.message.slice(0, 120));
          await route.abort().catch(() => {});
        });
      await chain;
    });
    await page.addInitScript(
      ({ id, dark }) => {
        localStorage.setItem("heatgrid-theme", dark ? "dark" : "light");
        if (id)
          localStorage.setItem(
            "sb-127-auth-token",
            JSON.stringify({
              user: { id },
              access_token: "test-" + id,
              refresh_token: "local-only",
              token_type: "bearer",
              expires_in: 3600,
              expires_at: Math.round(Date.now() / 1000) + 3600,
            }),
          );
      },
      { id: user ? id(user) : null, dark: width < 1024 },
    );
    await page.goto(app + path, { waitUntil: "domcontentloaded", timeout: 90000 });
  }
  const btn = (name) => page.getByRole("button", { name, exact: true }).first();
  const click = async (name) => btn(name).click();
  const shot = async (name) => {
    await page.waitForTimeout(420);
    await page.screenshot({ path: "test-results/civic-" + name + ".png" });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  };
  const command = async (name, note) => {
    await click(name);
    if (note) await page.locator("dialog[open] textarea[name=note]").last().fill(note);
    await click("Confirm " + name.toLowerCase());
    await btn("Confirm " + name.toLowerCase()).waitFor({ state: "hidden" });
  };
  try {
    await open(3, "/reports/" + id(20));
    await btn("Request information").waitFor();
    await shot("review");
    await command("Request information", "Which side of the road?");
    await open(1, "/my-activity", 375);
    await btn("Propose a cleanup").waitFor();
    await shot("activity");
    await click("Propose a cleanup");
    await shot("proposal");
    await page.fill("input[name=title]", "Market volunteers");
    await page.fill("input[name=place]", "Market gate");
    await page.fill("input[name=start]", new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    await page.fill("textarea[name=note]", "Remove litter around the market entrance.");
    await page
      .locator("dialog[open] .leaflet-container")
      .first()
      .click({ position: { x: 125, y: 70 } });
    await click("Confirm propose a cleanup");
    await btn("Confirm propose a cleanup").waitFor({ state: "hidden" });
    await page.getByText("Market volunteers", { exact: true }).first().waitFor();
    await page.goto(app + "/reports/" + id(20));
    await command("Send information", "On the west side of the road");
    await open(3, "/reports/" + id(20), 768);
    await command("Verify");
    await click("Assign operator");
    await shot("assignment");
    await page.locator("dialog[open] [aria-haspopup=listbox]").first().click();
    await page
      .getByRole("option")
      .filter({ hasText: /Water operator/i })
      .first()
      .click();
    await click("Confirm assign operator");
    await btn("Confirm assign operator").waitFor({ state: "hidden" });
    await open(4, "/operator", 390);
    await click("Review details");
    await command("Start work");
    await btn("Add completion photo").waitFor();
    await shot("operator");

    await click("Add completion photo");
    await page.locator("input[name=image]").setInputFiles("test-results/civic-proposal.png");
    await click("Confirm add completion photo");
    await btn("Confirm add completion photo").waitFor({ state: "hidden" });
    await btn("View Completion photo 1").waitFor();
    await command("Submit completion", "Cleared and checked the pavement.");
    await open(3, "/admin");
    await click("Review pending reports (1)");
    await page.locator(".civic-directory").waitFor();
    await page.locator(".civic-directory").scrollIntoViewIfNeeded();
    await shot("directory");
    await open(3, "/reports/" + id(20));
    await click("View Completion photo 1");
    await page.keyboard.press("Escape");
    await click("Approve resolution");
    await page
      .locator("dialog[open] textarea[name=note]")
      .last()
      .fill("Site restored and inspection complete.");
    await page.locator("dialog[open] .exit-box > button").first().click();
    await click("Confirm");
    await page
      .getByText(/Resolved · Medium/)
      .first()
      .waitFor();
    await open(3, "/admin");
    await click("Manage cleanups");
    await click("Create cleanup");
    await shot("create");
    await page.keyboard.press("Escape");
    await page
      .locator(".case-row")
      .filter({ hasText: "Market volunteers" })
      .getByRole("button", { name: "Review details" })
      .first()
      .click();
    await click("Approve & publish");
    await page.fill(
      "dialog[open] input[name=end]",
      new Date(Date.now() + 90000000).toISOString().slice(0, 16),
    );
    await page.fill("input[name=capacity]", "10");
    await page.fill("textarea[name=instructions]", "Bring gloves and meet at the gate");
    await click("Confirm approve & publish");
    await btn("Confirm approve & publish").waitFor({ state: "hidden" });
    const event = (await db.query("select id from cleanup_events where title='Market volunteers'")).rows[0]
      .id;
    await open(2, "/cleanups/" + event, 390);
    await click("Join cleanup");
    await btn("Withdraw from cleanup").waitFor();
    await shot("registered");
    await open(1, "/reports/" + id(20), 320);
    await page.getByText("Resolved", { exact: false }).first().waitFor();
    await btn("Request reopening").waitFor();
    await shot("timeline");
    await open(3, "/reports/" + id(21));
    await command("Verify");
    await open(2, "/cleanups", 390);
    await click("Community reports");
    await btn("Propose cleanup").waitFor();
    await shot("community");
    await click("Propose cleanup");
    const popup = page.locator(".case-action dialog[open]");
    assert.match(await popup.locator("input[name=title]").inputValue(), /Blocked Drainage/i);
    await popup.locator("input[name=place]").fill("West gate");
    await popup.locator("input[name=start]").fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    await popup.locator("textarea[name=note]").fill("Organize a public cleanup");
    await click("Confirm propose cleanup");
    await btn("Confirm propose cleanup").waitFor({ state: "hidden" });
    await open(3, "/cleanups", 1024);
    await click("Create cleanup");
    await btn("Choose an existing report").click();
    await page
      .getByRole("option")
      .filter({ hasText: /Blocked Drainage/i })
      .click();
    await shot("selected");
    await open(0, "/signup", 375);
    await btn("Create citizen account").waitFor();
    await shot("signup");
    await page.fill("input[name=display]", "Local volunteer");
    await page.fill("input[name=email]", "test@example.invalid");
    const pass = crypto.randomUUID();
    await page.fill("input[name=password]", pass);
    await page.fill("input[name=confirm]", pass);
    await click("Create citizen account");
    await page.getByText(/Check your inbox for the confirmation/).waitFor();
    assert.deepEqual(errors, []);
    console.log("Passed civic browser workflow");
  } catch (err) {
    console.log(
      errors.slice(0, 4),
      (await page.locator("dialog[open]").allInnerTexts()).join(" ").slice(-400),
    );
    await page.screenshot({ path: "test-results/civic-error.png" });
    throw err;
  } finally {
    await browser.close();
    await db.exec("rollback");
  }
}
