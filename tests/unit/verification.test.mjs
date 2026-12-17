import test from "node:test";
import assert from "node:assert/strict";
import { cnicDigits, formatCnic, cnicError, maskCnic, toAcres, checkFile, verificationDraftError } from "../../src/services/farmerVerificationService.js";

test("CNIC: digits, formatting and checks", () => {
  assert.equal(cnicDigits("35201-1234567-1"), "3520112345671");
  assert.equal(formatCnic("3520112345671"), "35201-1234567-1");
  assert.equal(formatCnic("35201"), "35201");
  assert.equal(cnicError("35201-1234567-1"), "");
  assert.match(cnicError("12345"), /13 digits/);
  assert.match(cnicError("9520112345671"), /1–7/);
});

test("only a masked CNIC ever leaves the browser", () => {
  assert.equal(maskCnic("35201-1234567-1"), "35201-*******-1");
  assert.equal(maskCnic("123"), null);
});

test("land area units", () => {
  assert.equal(toAcres(8, "kanal"), 1);
  assert.equal(toAcres(5, "acre"), 5);
});

test("uploaded proof files: size and type", () => {
  assert.equal(checkFile({ size: 1000, type: "image/jpeg" }), "");
  assert.equal(checkFile({ size: 1000, type: "application/pdf" }), "");
  assert.match(checkFile({ size: 6 * 1024 * 1024, type: "image/png" }), /5 MB/);
  assert.match(checkFile({ size: 10, type: "text/html" }), /photo or a PDF/);
});

test("verification form: each missing piece is reported in turn", () => {
  const img = { size: 1000, type: "image/jpeg" };
  const ok = { proof: "land_record", cnic: "3520112345671", cnicFront: img, cnicBack: img, proofFiles: [img] };
  assert.equal(verificationDraftError(ok), "");
  assert.match(verificationDraftError({ ...ok, proof: "" }), /Choose which proof/);
  assert.match(verificationDraftError({ ...ok, proof: "govt_card", govtCard: " " }), /Kissan Card/);
  assert.match(verificationDraftError({ ...ok, cnicBack: null }), /front and back/);
  assert.match(verificationDraftError({ ...ok, proofFiles: [] }), /proof document/);
  assert.match(verificationDraftError({ ...ok, proof: "" }, true), /ثبوت/);
});
