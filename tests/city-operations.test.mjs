import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { cityFile } from "../lib/cityDownload.ts";

const example = [
  {
    name: "Stations",
    headers: ["Name", "Count"],
    rows: [
      ["=SUM(A1:A3)", 2],
      ['Clifton, "west"', 1],
    ],
  },
  { name: "Areas", headers: ["Area", "Total"], rows: [["Karachi", 3]] },
];
test("CSV uses a single header, quotes fields and neutralizes formulas", async () => {
  const body = await (await cityFile("CSV", example, "Demo", () => {})).text();
  assert.equal(body.split("\r\n").length, 4);
  assert.match(body, /Name","Count","Area","Total/);
  assert.ok(body.includes("'=SUM(A1:A3)"));
  assert.ok(body.includes('Clifton, ""west""'));
});
test("Excel sheets preserve numbers, freeze headers and exclude formulas", async () => {
  const file = await cityFile("Excel", example, "Demo", () => {});
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  assert.deepEqual(
    book.worksheets.map((s) => s.name),
    ["Stations", "Areas"],
  );
  const first = book.worksheets[0];
  assert.equal(first.getCell("B4").value, 2);
  assert.equal(first.getCell("A4").formula, undefined);
  assert.equal(first.views[0].ySplit, 3);
});
test("PDF repeats branding and pagination across large tables", async () => {
  const file = await cityFile(
    "PDF",
    [{ ...example[0], rows: Array(120).fill(["Test", 1]) }],
    "Demo",
    () => {},
  );
  const body = Buffer.from(await file.arrayBuffer()).toString("latin1");
  const pages = body.match(/\/Type \/Page\b/g).length;
  assert.ok(pages > 1);
  assert.equal(body.match(/HeatGrid Karachi/g).length, pages);
  assert.equal(body.match(/City Operations/g).length, pages);
});
test("local preview only accepts supported roles on loopback with opt-in", async () => {
  const old = process.env.NEXT_PUBLIC_LOCAL_DEMO;
  try {
    process.env.NEXT_PUBLIC_LOCAL_DEMO = "true";
    global.window = { location: { hostname: "example.com" } };
    global.sessionStorage = { getItem: () => "Admin" };
    const { demoRole } = await import("../lib/localDemo.ts");
    assert.equal(demoRole(), null);
    window.location.hostname = "localhost";
    assert.equal(demoRole(), "Admin");
    sessionStorage.getItem = () => "Coordinator";
    assert.equal(demoRole(), null);
  } finally {
    delete global.window;
    delete global.sessionStorage;
    if (old === undefined) delete process.env.NEXT_PUBLIC_LOCAL_DEMO;
    else process.env.NEXT_PUBLIC_LOCAL_DEMO = old;
  }
});
