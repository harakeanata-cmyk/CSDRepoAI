import test from "node:test";
import assert from "node:assert/strict";
import { assertValidPersonNameFields, validatePersonNameFields } from "./nameValidation.js";

const validName = { first_name: "Juan", middle_name: "Santos", last_name: "Dela Cruz", suffix: "" };

test("validatePersonNameFields accepts an ordinary full name", () => {
  const result = validatePersonNameFields(validName);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.normalized, validName);
});

test("validatePersonNameFields accepts accents, hyphens, apostrophes and initials", () => {
  const result = validatePersonNameFields({
    first_name: "José María",
    middle_name: "O'Neil",
    last_name: "Santos-Reyes",
    suffix: "Jr.",
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test("validatePersonNameFields accepts Roman numeral suffixes", () => {
  for (const suffix of ["II", "III", "IV", "v"]) {
    assert.equal(validatePersonNameFields({ ...validName, suffix }).ok, true, `suffix ${suffix}`);
  }
});

test("validatePersonNameFields trims and collapses extra spaces", () => {
  const result = validatePersonNameFields({ first_name: "  Maria   Clara ", middle_name: " Luna", last_name: "Cruz  ", suffix: "  " });
  assert.equal(result.ok, true);
  assert.equal(result.normalized.first_name, "Maria Clara");
  assert.equal(result.normalized.middle_name, "Luna");
  assert.equal(result.normalized.last_name, "Cruz");
  assert.equal(result.normalized.suffix, "");
});

test("validatePersonNameFields requires first, middle and last names", () => {
  const result = validatePersonNameFields({});
  assert.equal(result.ok, false);
  assert.equal(result.errors.first_name, "Please enter your first name.");
  assert.equal(result.errors.middle_name, "Please enter your middle name.");
  assert.equal(result.errors.last_name, "Please enter your last name.");
  assert.equal(result.errors.suffix, undefined);
});

test("validatePersonNameFields rejects digits, symbols and over-long names", () => {
  for (const bad of ["Juan2", "Juan@", "<script>", "-Juan", "Juan--Cruz", "A".repeat(101)]) {
    const result = validatePersonNameFields({ ...validName, first_name: bad });
    assert.equal(result.ok, false, `expected "${bad.slice(0, 20)}" to be rejected`);
    assert.match(result.errors.first_name, /valid name/);
  }
});

test("validatePersonNameFields rejects an invalid suffix", () => {
  const result = validatePersonNameFields({ ...validName, suffix: "3rd!" });
  assert.equal(result.ok, false);
  assert.match(result.errors.suffix, /valid name/);
});

test("assertValidPersonNameFields returns cleaned names when valid", () => {
  assert.deepEqual(assertValidPersonNameFields({ ...validName, first_name: " Juan " }), validName);
});

test("assertValidPersonNameFields throws with field errors attached when invalid", () => {
  assert.throws(
    () => assertValidPersonNameFields({ ...validName, last_name: "" }),
    (error) => error.message === "Please enter your last name." && error.fieldErrors.last_name === error.message,
  );
});
