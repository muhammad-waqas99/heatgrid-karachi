// Run against an isolated local preview build with Playwright available via NODE_PATH.
// node tests/browser-audit.mjs http://127.0.0.1:3000
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const url = new URL(process.argv[2] || "http://127.0.0.1:3000");
assert.equal(url.hostname, "127.0.0.1");
const browser = await chromium.launch(
  process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
);
const page = await browser.newPage({ viewport: { width: 320, height: 640 }, colorScheme: "light" });
page.setDefaultTimeout(6500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  window.unexpectedShift = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.unexpectedShift += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
});
async function open(path) {
  await page.goto(url.origin + path, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(700);
}
const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
const wait = (ms) => page.waitForTimeout(ms);
const visibleFocus = () =>
  page.evaluate(() => {
    const a = document.activeElement,
      r = a.getBoundingClientRect();
    return (
      r.top >= 0 &&
      r.bottom <= innerHeight &&
      a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    );
  });
try {
  await open("/trip");
  assert.equal(await page.locator(".demo-tag:visible").count(), 1, "Preview required");
  const landmark = button("Start landmark");
  async function pickLandmark(name, field = "Start") {
    await button(field + " landmark").click();
    await page.getByRole("option").filter({ hasText: name }).click();
  }
  await pickLandmark("Tariq Road Camp");
  await button("Find nearby water").click();
  const closed = page.locator(".station-option").filter({ hasText: "Tariq Road Camp" });
  assert.match(await closed.innerText(), /Closed/);
  assert.equal(await closed.locator("button").count(), 0);

  await pickLandmark("Saddar Relief Camp");
  await button("Find nearby water").click();
  assert(await button(/Use as destination .*Saddar Relief Camp/).isDisabled());
  assert.match(
    await page.locator(".station-option").filter({ hasText: "Saddar Relief Camp" }).innerText(),
    /Current start/,
  );
  const labels = await page
    .locator('.station-option button[aria-label^="Use as destination"]')
    .evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
  assert(
    labels.length > 1 &&
      labels.every((name) => /^Use as destination .+/.test(name)) &&
      new Set(labels).size === labels.length,
  );
  assert.doesNotMatch(await page.locator("main").innerText(), /No routing key/i);
  assert.equal(await landmark.evaluate((el) => getComputedStyle(el).borderTopStyle), "solid");
  for (const mode of ["Walk", "Road"]) {
    await button(mode).click();
    const rider = page.locator("input[type=checkbox]");
    if (mode === "Road") await rider.check();
    await button("Load sample trip").click();
    const line = page.locator(".hg-route").first();
    await line.waitFor({ state: "attached" });
    await wait(800);
    const route = await line.getAttribute("d");
    assert(route);
    await button(mode).click();
    await wait(350);
    assert.equal(await line.getAttribute("d"), route);
    if (mode === "Road") assert(await rider.isChecked());
    const b = await button("Destination landmark").innerText();
    await page.locator(".stop-card[data-picked=true]").waitFor();
    await button("Compare direct route").click();
    assert.match(await page.locator(".trip-summary").innerText(), /Direct A .* B/);
    await button("Hide direct route").click();
    await page.locator(".water-waypoint").waitFor();
    assert.equal(await button("Destination landmark").innerText(), b);
    await page.locator(".stop-card").getByRole("button", { name: "Remove stop" }).click();
    assert.equal(await page.locator(".water-waypoint").count(), 0);
    if (mode === "Road") assert.notEqual(await line.getAttribute("d"), route);
    const a = await landmark.innerText();
    for (const name of ["Mazar Gate Camp", "Frere Hall Camp"]) {
      await button("Add to route — " + name).click();
      await button("Remove from route — " + name).waitFor();
      assert.equal(await page.locator(".water-waypoint").count(), 1);
      assert.equal(await landmark.innerText(), a);
      assert.equal(await button("Destination landmark").innerText(), b);
      assert.match(await page.locator(".trip-summary").innerText(), new RegExp(name));
    }
    await button("Remove from route — Frere Hall Camp").click();
    assert.equal(await page.locator(".water-waypoint").count(), 0);
  }
  console.log("HG-01/04/05/07/14/15 trip guards, route and labels passed");
  await open("/");
  assert.equal(await page.getByText("Demo preview", { exact: true }).count(), 1);
  const query = page.locator("input[type=search]");
  const count = async (n) => {
    await button("View list (" + n + ")").waitFor();
  };
  await count(12);
  await button("Search stations").click();
  await query.fill("Saddar");
  await count(2);
  await query.fill("z".repeat(180));
  await count(0);
  await button("Reset").click();
  await count(12);
  await button("Water").click();
  await page.locator("input[type=checkbox]").first().check();
  await count(6);
  await button("Reset").click();
  await button("Waste").click();
  await count(15);
  await button("Reset").click();
  for (const key of ["Escape", "Close"]) {
    const row = page.locator("[data-place]").last();
    await row.press("Enter");
    await button("Close details").waitFor();
    if (key === "Escape") await page.keyboard.press(key);
    else await button("Close details").click();
    await wait(400);
    assert(await row.evaluate((el) => el === document.activeElement));
    assert(await visibleFocus());
  }
  console.log("HG-02/06 focus, preview and results passed");
  for (const path of ["/showcase", "/showcase/index.html#overview"]) {
    await open(path);
    const f = page.frames().at(-1);
    await f.waitForSelector(".app-launcher");
    assert(await f.evaluate(() => window.unexpectedShift < 0.1));
    assert(await page.evaluate(() => window.unexpectedShift < 0.1));
    await f.click(".app-launcher");
    await wait(260);
    assert.equal(await f.locator(".live-app-links a:visible").count(), 10);
    assert(
      await f.evaluate(() =>
        [...document.querySelectorAll(".live-app-links a")].every((a) => {
          const r = a.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight && a.target === "_top" && r.height >= 44;
        }),
      ),
    );
    await page.setViewportSize({ width: 844, height: 390 });
    await wait(350);
    assert(await f.locator("#involve").evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    for (const index of [0, 9]) {
      const item = f.locator(".live-app-links a").nth(index);
      await item.focus();
      await item.scrollIntoViewIfNeeded();
      assert(
        await item.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(box.x + 10, box.y + 14));
        }),
      );
    }
    await page.setViewportSize({ width: 320, height: 640 });
    await wait(350);
    await f.click("#lang");
    await f.getByText("Shehar ka naqsha").waitFor();
    if (path === "/showcase") await page.getByText(/Naqshay par wapas/).waitFor();
    await page.keyboard.press("Escape");
    assert(await f.evaluate(() => document.activeElement.matches(".app-launcher")));
    await f.click("#lang");
    for (let i = 0; i < 5; i++) {
      await wait(750);
      assert(
        await f.evaluate(() =>
          ["#prev", "#next", "#menu"].every((s) => {
            const b = document.querySelector(s).getBoundingClientRect();
            return b.width >= 44 && b.height >= 44;
          }),
        ),
      );
      if (path === "/showcase")
        assert(
          await page.evaluate(
            () =>
              document.querySelector("iframe").getBoundingClientRect().top >=
              document.querySelector("main a").getBoundingClientRect().bottom,
          ),
        );
      const reset = f.locator("#reset");
      if (await reset.isVisible()) {
        await reset.scrollIntoViewIfNeeded();
        assert(
          await reset.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          }),
        );
        await reset.click();
      }
      if (i < 4) await f.click("#next");
    }
  }
  console.log("HG-03/08/09/10/11/12 story passed");
  await open("/operator");
  await page.locator(".gate button").click();
  await button(/^Operator$/i).click();
  assert.equal(await page.locator('#account-panel a[href="/login"]').count(), 1);
  await page.keyboard.press("Escape");
  assert(await visibleFocus());
  console.log("HG-13 preview account passed");
  await open("/cleanups/10000000-0000-4000-8000-000000000201");
  assert(await page.evaluate(() => window.unexpectedShift < 0.1));
  await button(/Open citizen/).click();
  if (await button("Join cleanup").isVisible()) await button("Join cleanup").click();
  await button("Hold to withdraw").click({ delay: 140 });
  await wait(950);
  await button("Withdraw from cleanup").click();
  await button("Cancel").click();
  await button("Hold to withdraw").click({ delay: 1100 });
  await button("Join cleanup").waitFor();
  console.log("HG-16 cleanup stability, cancellation and preview withdrawal passed");
  await open("/admin");
  await page.locator(".gate button").click();
  await button("Stations").click();
  await page.getByPlaceholder("Search stations").fill("Saddar");
  await page.getByText("2 matching stations").waitFor();
  await button("Reset filters").click();
  await page.getByText("12 matching stations").waitFor();
  await button("Overview").click();
  await page.locator(".station-chart").getByText("Closed", { exact: true }).click();
  await page.getByText(/1 matching station/).waitFor();
  assert.match(await page.locator(".record-table").innerText(), /Tariq Road/);
  await button("Overview").click();
  await button(/Review pending reports/).click();
  await button("Reject report").click();
  await page.locator("dialog").getByText("Cancel").click();
  assert(await button("Reject report").isVisible());
  await page.getByPlaceholder("Search reports").fill("x".repeat(75));
  await page.getByText("No reports to review.").waitFor();
  assert.equal(await page.locator(".analytics .plot p").count(), 3);
  await open("/trip");
  await pickLandmark("Saddar Relief Camp");
  await pickLandmark("Mazar Gate Camp", "Destination");
  assert.equal(await page.locator(".station-option").count(), 0);
  await button("Swap locations").click();
  assert.match(await page.locator(".point-choice").first().innerText(), /Mazar Gate/);

  await pickLandmark("Tariq Road Camp");
  await button("Swap locations").click();
  assert.match(await page.locator(".point-choice").first().innerText(), /Tariq Road/);
  await open("/cleanups");
  await page.locator(".lookup input").fill("zzzz");
  await page.getByText("No matching cleanups.").waitFor();
  await page.keyboard.press("Escape");
  assert(await page.locator(".event-tile").first().isVisible());
  console.log("Admin filters, report cancellation, trip swaps and cleanup search passed");
  await open("/login");
  await button("Show password").click();
  assert.equal(await page.locator("#account-password").getAttribute("type"), "text");
  await button("Hide password").click();
  await button("Preview roles").click();
  await button("Citizen preview").waitFor();
  await button("Continue as Guest").click();
  await page.waitForURL(url.origin + "/");
  await button("Search stations").click();
  await page.keyboard.type("Saddar");
  await page.locator("#place-suggestions").waitFor();
  await count(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.locator(".details h2").filter({ hasText: "Saddar" }).waitFor();
  await button("Close details").click();
  await button("Reset").click();
  await button("Status All places").click();
  await button("Closed").click();
  await count(1);
  await button("Reset").click();
  await button("12 km").click();
  assert.equal(await button("12 km").getAttribute("aria-pressed"), "true");
  await page.locator(".place-strip button").first().click();
  assert.equal(
    await page.locator(".details h2").textContent(),
    await page.locator('.place-strip [aria-pressed="true"] strong').textContent(),
  );
  console.log("Login, guest access, keyboard search, station selection and coverage passed");
  {
    const p = page,
      go = open,
      btn = (name) => p.getByRole("button", { name, exact: true }),
      click = (name) => btn(name).first().click();
    await p.setViewportSize({ width: 1440, height: 900 });

    await go("/reports/new");
    await p.locator(".demo-tag:visible").waitFor();
    await click("Open citizen preview");
    const geo = () =>
      p
        .locator(".report-form>section,.report-form .map-frame")
        .evaluateAll((els) => els.map((e) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]));
    await wait(750);
    const before = await geo();
    await p.locator("textarea").fill("Fictional demo waste");
    await click("Enter coordinates manually");
    await wait(300);
    assert.deepEqual(await geo(), before);
    await p.getByLabel("Latitude").fill("24.861");
    await p.getByLabel("Longitude").fill("67.035");
    await click("Place pin");
    await wait(400);
    assert.deepEqual(await geo(), before);
    console.log("stable", before);
    await p.getByLabel("Public landmark").fill("Sample park");
    await p.getByRole("checkbox").check();
    const input = p.locator("input[type=file]").first();
    await input.setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") });
    await p.getByText(/Choose a readable/).waitFor();
    let files = ["public/brand/karachi-emblem.png", "app/apple-icon.png"];
    await input.setInputFiles(files);
    await btn("Remove photo 2").waitFor();
    await click("Remove photo 2");
    await input.setInputFiles(files[1]);
    await btn("Replace photo 2").waitFor();
    await click("Submit demo report");
    await btn("View Demo photo 1").waitFor();
    await click("View Demo photo 1");
    await click("Next photo");
    await click("Zoom in");
    await click("Close photos");
    console.log("photo pass");
    await p.locator('.primary-nav a[href="/my-activity"]').click();
    await btn("View Demo photo 1").waitFor();
    await wait(450);
    const drawer = btn("Data table").first();
    await drawer.scrollIntoViewIfNeeded();
    const y = (await drawer.boundingBox()).y;
    await drawer.click();
    await wait(300);
    assert.equal((await drawer.boundingBox()).y, y);
    await p.keyboard.press("Escape");
    console.log("table pass");
    await go("/water-reminder");
    await click("+250 ml");
    await click("+100 ml");
    await p.locator("[name=minutes]").fill("22");
    await click("Save preferences");
    await p.getByRole("switch").click();
    await click("Water break reminder");
    await p.getByText("22 minutes").first().waitFor();
    await p.keyboard.press("Escape");
    await p.reload();
    await p.getByRole("meter").getByText("350 ml", { exact: true }).waitFor();
    assert.equal(await p.getByRole("switch").getAttribute("aria-checked"), "true");
    await click("Reset today’s intake");
    await click("Confirm");
    await p.getByText("0 ml", { exact: true }).first().waitFor();
    console.log("water pass");
    await go("/");
    const strip = p.locator(".place-strip");
    await strip.scrollIntoViewIfNeeded();
    const pos = await strip.boundingBox();
    await p.mouse.move(pos.x + pos.width * 0.75, pos.y + 25);
    await p.mouse.down();
    await p.mouse.move(pos.x + 30, pos.y + 25, { steps: 17 });
    await p.mouse.up();
    await wait(600);
    assert((await strip.evaluate((e) => e.scrollLeft)) > 0);
    assert.equal(await btn("Close details").count(), 0);
    await strip.locator("button").first().focus();
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("Enter");
    await btn("Close details").waitFor();
    console.log("drag and keys pass");
  }
  await open("/operator");
  await button("Open operator preview").click();
  const stations = page.locator(".desk-list > button");
  assert.equal(await stations.count(), 12);
  const chooseStation = (name) => stations.filter({ hasText: name }).click();
  await chooseStation("Numaish");
  await page.locator(".desk-fields .select-trigger").first().click();
  await page.getByRole("option", { name: "Closed", exact: true }).click();
  await button("Update demo station").click();
  for (const name of ["Saddar Relief", "Numaish"]) {
    await chooseStation(name);
    assert.equal(
      await page.locator(".desk-fields select[name=status]").inputValue(),
      name === "Numaish" ? "closed" : "open",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
