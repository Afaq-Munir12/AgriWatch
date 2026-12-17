import test from "node:test";
import assert from "node:assert/strict";
import { half, halfOf, inWin, halvesUntil, halvesSince, cropCalendar, regionOfProvince, CALENDAR } from "../../src/v3/crops/calendarData.js";
import { cropStatus } from "../../src/v3/crops/calendarStatus.js";
import { CROPS } from "../../src/v3/crops/cropTable.js";

test("half-month index", () => {
  assert.equal(half("Jan1"), 1);
  assert.equal(half("Nov1"), 21);
  assert.equal(half("Dec2"), 24);
  assert.equal(halfOf(new Date(2026, 11, 16)), 24);
  assert.equal(halfOf(new Date(2026, 0, 15)), 1);
});

test("windows that wrap the year end", () => {
  const win = { from: 22, to: 5 }; // Nov2 → Mar1
  assert.ok(inWin(24, win) && inWin(1, win) && !inWin(10, win));
  assert.equal(halvesUntil(20, win), 2);
  assert.equal(halvesSince(7, win), 2);
});

test("every crop in the crop table has a calendar", () => {
  const missing = CROPS.filter((c) => !CALENDAR[c.id]).map((c) => c.id);
  assert.deepEqual(missing, []);
  assert.ok(CROPS.length >= 77);
});

test("provinces map to calendar regions", () => {
  assert.equal(regionOfProvince("Punjab"), "punjab");
  assert.equal(regionOfProvince("Sindh"), "sindh");
  assert.equal(regionOfProvince("Gilgit Baltistan"), "hills");
});

test("wheat in Punjab: sow in November, late in mid-December, harvest in April", () => {
  const cal = cropCalendar("wheat", "punjab");
  assert.equal(cropStatus(cal, half("Nov1")).key, "sow");
  assert.equal(cropStatus(cal, half("Dec2")).key, "late");
  assert.equal(cropStatus(cal, half("Apr2")).key, "harvest");
  assert.equal(cropStatus(cal, half("Feb1")).key, "growing");
});

test("every crop gives a valid status in every half-month (no crashes)", () => {
  const ok = new Set(["harvest", "sow", "plant", "nursery", "transplant", "late", "soon", "growing", "orchard", "off"]);
  for (const c of CROPS) for (const region of ["punjab", "sindh", "kp", "balochistan", "hills"]) for (let h = 1; h <= 24; h++) {
    const s = cropStatus(cropCalendar(c.id, region), h, c.group === "fruit");
    assert.ok(ok.has(s.key), `${c.id} ${region} ${h}: ${s.key}`);
  }
});
