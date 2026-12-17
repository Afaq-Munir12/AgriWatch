import test from "node:test";
import assert from "node:assert/strict";
import { urduName, chakName, nameKey, placeIn } from "../../src/v3/plain/urduNames.js";

test("well-known places have their Urdu spelling", () => {
  assert.equal(urduName("Rawalpindi"), "راولپنڈی");
  assert.equal(urduName("D. I. Khan"), "ڈیرہ اسماعیل خان");
  assert.equal(urduName("Harnai"), "ہرنائی");
  assert.equal(urduName("Khyber Pakhtunkhwa"), "خیبر پختونخوا");
});

test("spelling variants and accents share one entry", () => {
  assert.equal(urduName("Arif Wala"), urduName("Arifwala"));
  assert.equal(urduName("Bāgh"), urduName("Bagh"));
  assert.equal(nameKey("Khairpur Mir’s"), "khairpurmirs");
});

test("canal-colony villages written in words become chak numbers", () => {
  assert.equal(chakName("Chak One Hundred Twelve -Nine Left"), "چک نمبر 112، 9 ایل");
  assert.equal(chakName("Chak Eighty-eight -Six Right"), "چک نمبر 88، 6 آر");
  assert.equal(chakName("Chak Five Hundred Seventy-five"), "چک نمبر 575");
  assert.equal(chakName("Chak One Hundred Eighty-five A Nine Left"), "چک نمبر 185 اے، 9 ایل");
  assert.equal(chakName("Lahore"), null);
});

test("unknown names stay in English letters; Urdu input is kept", () => {
  assert.equal(urduName("Some New Town"), "Some New Town");
  assert.equal(urduName("میرا گاؤں"), "میرا گاؤں");
  assert.equal(urduName(""), "");
  assert.equal(placeIn("Lahore", "en"), "Lahore");
  assert.equal(placeIn("Lahore", "ur"), "لاہور");
});
