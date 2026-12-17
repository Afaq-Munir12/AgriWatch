import test from "node:test";
import assert from "node:assert/strict";
import { sentences } from "../../src/v3/plain/speech.js";

test("long reports are split into short sentences for the phone's voice", () => {
  const text = "پہلا جملہ۔ دوسرا جملہ؟ Third sentence. " + "لمبا، ".repeat(80) + "آخر۔";
  const parts = sentences(text, 200);
  assert.ok(parts.length >= 4);
  assert.ok(parts.every((p) => p.length <= 200), "no part longer than 200 characters");
  assert.equal(parts.join(" ").replace(/\s+/g, " ").length, text.trim().replace(/\s+/g, " ").length);
  assert.deepEqual(sentences(""), []);
});
