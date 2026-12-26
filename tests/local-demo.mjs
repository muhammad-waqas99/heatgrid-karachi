// Run against a loopback production build with NEXT_PUBLIC_LOCAL_DEMO=true.
// Playwright is supplied via NODE_PATH, as in browser-audit.mjs.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch(
  process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
);
try {
  const page = await browser.newPage();
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const url = "http://localhost:3003";
  await page.goto(url + "/login", { waitUntil: "domcontentloaded" });
  await button("Quick Demo Access").click();
  let calls = 0,
    errors = 0;
  page.on("pageerror", () => errors++);
  for (const [role, path] of [
    ["Guest", "/"],
    ["Citizen / Rider", "/my-activity"],
    ["Station Operator", "/operator"],
    ["Administrator", "/admin"],
  ]) {
    await button(role).click();
    await page.waitForURL(url + path);
    await page.locator(".demo-tag:visible").waitFor();
    if (role === "Guest")
      page.on("request", (request) => {
        const { hostname, pathname } = new URL(request.url());
        if (hostname.includes("supabase.") || pathname === "/api/evidence") calls++;
      });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".demo-tag:visible").waitFor();
    assert.equal(await page.locator(".gate").count(), 0);
    if (role === "Administrator") {
      await page.locator(".city-ops").waitFor();
      for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        for (const name of [
          "Overview",
          "Stations",
          "Reports",
          "Cleanups",
          "Coverage",
          "Stock",
          "Operators",
        ]) {
          await page.locator(".ops-tabs").getByRole("button", { name, exact: true }).click();
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth),
            width,
            name + " at " + width,
          );
        }
      }
    }
    await page.locator(".profile .account-control>button").click();
    await page.getByText("Switch Demo Role", { exact: true }).first().click();
    await button("Exit Demo").waitFor();
    console.log(role, "passed");
  }
  assert.equal(calls, 0);
  assert.equal(errors, 0);
  await button("Exit Demo").click();
  await page.locator("input[type=email]").waitFor();
  await page.goto(url + "/admin", { waitUntil: "domcontentloaded" });
  await page.locator(".gate").waitFor();
  assert.equal(await page.locator(".city-ops").count(), 0);
  console.log("Demo isolation, layout and exit passed");
} finally {
  await browser.close();
}
