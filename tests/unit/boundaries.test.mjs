import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { urduName } from "../../src/v3/plain/urduNames.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../../src/assets/${f}`, import.meta.url), "utf8"));
const D = load("pakistan-districts.geo.json");
const T = load("pakistan-tehsils.geo.json");
const LITE = load("pakistan-districts-lite.geo.json");

test("official boundaries: 160 districts, 577 tehsils, unique IDs", () => {
  assert.equal(D.features.length, 160);
  assert.equal(T.features.length, 577);
  assert.equal(new Set(D.features.map((f) => f.properties.id)).size, 160);
  assert.equal(new Set(T.features.map((f) => f.properties.id)).size, 577);
  assert.ok(D.features.every((f) => /^DIST_PK\d+$/.test(f.properties.id)));
  assert.match(D.attribution, /COD-AB/);
});

test("every tehsil belongs to a district in the district file", () => {
  const ids = new Set(D.features.map((f) => f.properties.id));
  const orphans = T.features.filter((f) => !ids.has(f.properties.dist_id)).map((f) => f.properties.id);
  assert.deepEqual(orphans, []);
});

test("light copy for the home page has the same 160 districts", () => {
  assert.deepEqual(new Set(LITE.features.map((f) => f.properties.id)), new Set(D.features.map((f) => f.properties.id)));
});

test("every geometry is a non-empty polygon inside Pakistan's box", () => {
  for (const f of [...D.features, ...T.features]) {
    assert.ok(["Polygon", "MultiPolygon"].includes(f.geometry.type), f.properties.id);
    const pts = JSON.stringify(f.geometry.coordinates).match(/-?\d+\.?\d*/g).map(Number);
    for (let i = 0; i < pts.length; i += 2) {
      assert.ok(pts[i] > 60 && pts[i] < 78 && pts[i + 1] > 23 && pts[i + 1] < 38, `${f.properties.id} out of bounds`);
    }
  }
});

test("every district and tehsil name has an Urdu spelling", () => {
  const missing = [...D.features, ...T.features].map((f) => f.properties.name).filter((n) => urduName(n) === n);
  assert.deepEqual(missing, []);
});
