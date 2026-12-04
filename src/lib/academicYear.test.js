import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAcademicYear, validateAcademicYear } from "./academicYear.js";

test("normalizeAcademicYear trims and removes spaces around the dash", () => {
  assert.equal(normalizeAcademicYear(" 2025 - 2026 "), "2025-2026");
  assert.equal(normalizeAcademicYear("2025 -2026"), "2025-2026");
  assert.equal(normalizeAcademicYear("2025-2026"), "2025-2026");
});

test("normalizeAcademicYear treats empty values as an empty string", () => {
  assert.equal(normalizeAcademicYear(null), "");
  assert.equal(normalizeAcademicYear(undefined), "");
  assert.equal(normalizeAcademicYear(""), "");
});

test("validateAcademicYear accepts consecutive years and returns the normalized value", () => {
  assert.equal(validateAcademicYear("2025-2026"), "2025-2026");
  assert.equal(validateAcademicYear(" 2018 - 2019 "), "2018-2019");
});

test("validateAcademicYear rejects years that are not exactly one apart", () => {
  assert.throws(() => validateAcademicYear("2025-2027"), /valid academic year/);
  assert.throws(() => validateAcademicYear("2026-2025"), /valid academic year/);
  assert.throws(() => validateAcademicYear("2025-2025"), /valid academic year/);
});

test("validateAcademicYear rejects badly formatted values", () => {
  for (const value of ["", "2025", "25-26", "2025/2026", "abcd-efgh", "2025-2026-2027"]) {
    assert.throws(() => validateAcademicYear(value), /valid academic year/, `expected "${value}" to be rejected`);
  }
});
