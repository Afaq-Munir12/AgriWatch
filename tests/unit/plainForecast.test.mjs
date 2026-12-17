import test from "node:test";
import assert from "node:assert/strict";
import * as pf from "../../src/v3/plain/plainForecast.js";

const base = {
  forecast: { warning_group: 0, p_drought: 0.13, target_date: "2026-12-01" },
  drought: { category: "normal", pct_6m: 140, month: "2026-11-01", assessed: true },
  rain30: { category: "above", rain_mm: 34.5, normal_mm: 24.2, as_of_date: "2026-12-12" },
  health: { category: "healthy", month: "2026-11-01" },
  crop: { risk_level: "low", target_month: "2026-12-01" },
};

test("chance of drought is put in plain words", () => {
  assert.equal(pf.chanceWords(0.13).en, "low (about 1 in 8)");
  assert.equal(pf.chanceWords(0.02).en, "very low (less than 1 in 20)");
  assert.equal(pf.chanceWords(0.36).en, "possible (about 4 in 10)");
  assert.equal(pf.chanceWords(0.9).en, "very likely (about 9 in 10)");
  assert.equal(pf.chanceWords(null).en, "not known");
  assert.equal(pf.chanceWords(1.7).word.en, "very likely"); // clamped to 0…1
});

test("percent of normal becomes everyday words", () => {
  assert.equal(pf.usualWords(100).en, "about the usual");
  assert.equal(pf.usualWords(50).en, "about half the usual");
  assert.equal(pf.usualWords(300).en, "about 3 times the usual");
  assert.equal(pf.usualWords(undefined), null);
});

test("forecast levels follow the warning groups", () => {
  assert.equal(pf.nextMonthRain({ warning_group: 0, p_drought: 0.1 }).level, 0);
  assert.equal(pf.nextMonthRain({ warning_group: 1, p_drought: 0.3 }).level, 2);
  assert.equal(pf.nextMonthRain({ warning_group: 2, p_drought: 0.5 }).level, 3);
  // a warning that still needs SPI review is softened to "be prepared"
  assert.equal(pf.nextMonthRain({ warning_group: 1, p_drought: 0.3, warning_spi_review_required: true }).level, 1);
  assert.equal(pf.nextMonthRain(null), null);
});

test("overall picture: all clear names the forecast month (no 'next month')", () => {
  const o = pf.overall(base);
  assert.equal(o.level, 0);
  assert.equal(pf.say(o.headline, "en"), "No drought expected in December.");
  assert.equal(pf.say(o.headline, "ur"), "دسمبر میں خشک سالی کا خطرہ نہیں۔");
  assert.match(pf.say(o.support, "en"), /Recent rain was good/);
  assert.doesNotMatch(JSON.stringify(o), /next month/i);
});

test("overall picture escalates: forecast warning → prepare, severe → act now", () => {
  assert.equal(pf.overall({ ...base, forecast: { ...base.forecast, warning_group: 1, p_drought: 0.3 } }).level, 2);
  assert.equal(pf.overall({ ...base, forecast: { ...base.forecast, warning_group: 2, p_drought: 0.5 } }).level, 3);
  const pub = pf.overall({ ...base, forecast: { ...base.forecast, warning_group: 2 }, role: "public" });
  assert.match(pf.say(pub.headline, "en"), /look after animals/);
  assert.equal(pub.crops, null); // the public never sees crop readings
});

test("crop stress sentence names the month and falls back cleanly", () => {
  assert.match(pf.say(pf.cropsNow(base.health, base.crop).detail, "en"), /Risk of crop stress in December: low/);
  assert.match(pf.say(pf.cropsNow(base.health, { risk_level: "low" }).detail, "en"), /Risk of crop stress this month: low/);
});

test("what-to-do list: urgent steps first and different for the public", () => {
  const farmer = pf.actions({ level: 3, recent: pf.recentRain(base.rain30), role: "farmer", cropName: "wheat" });
  const pub = pf.actions({ level: 3, recent: pf.recentRain(base.rain30), role: "public" });
  assert.ok(farmer.length >= 4);
  assert.notDeepEqual(farmer.map((a) => a.text.en), pub.map((a) => a.text.en));
});

test("spoken report: place, status, every reading, steps and a disclaimer", () => {
  const o = pf.overall(base);
  const steps = pf.actions({ level: o.level, recent: o.recent, role: "farmer", cropName: "cotton" }).slice(0, 4);
  const ur = pf.spokenText({ o, steps, lang: "ur", place: "راولپنڈی", nextMonth: "دسمبر", role: "farmer" });
  for (const bit of ["راولپنڈی", "حالت", "دسمبر میں بارش", "پچھلے 30 دن", "پچھلے 6 مہینے", "فصلیں", "پہلا", "سرکاری الرٹ نہیں"]) assert.ok(ur.includes(bit), bit);
  assert.ok(ur.length < 1500, "fits the voice API limit");
  const en = pf.spokenText({ o, steps, lang: "en", place: "Rawalpindi", nextMonth: "December", role: "public" });
  assert.match(en, /^Here is the update for Rawalpindi\./);
  assert.doesNotMatch(en, /Crops in your area/); // public report has no crop part
  assert.match(en, /First, [a-z]/);
});

test("map readings for farmers name the month; public hides crops", () => {
  const detail = { forecast: base.forecast, health: base.health, crop: base.crop, rain30: base.rain30, drought: base.drought };
  const r = pf.mapReadings(detail, "en", true);
  assert.equal(r[0].k, "Rain in December");
  assert.ok(pf.mapReadings(detail, "en", false).every((x) => !/crop/i.test(x.k)));
});
