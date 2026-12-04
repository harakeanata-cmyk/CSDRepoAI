import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProgram, PROGRAM_OPTIONS } from "./programs.js";
import { SDG_LIST } from "./sdgList.js";
import { createUniqueStorageToken } from "./storagePath.js";

test("PROGRAM_OPTIONS lists each program once with a label", () => {
  const values = PROGRAM_OPTIONS.map(({ value }) => value);
  assert.deepEqual(values, ["BSIT", "BSCS", "BSCpE", "Associate/Diploma in Computer Technology", "BLIS"]);
  assert.equal(new Set(values).size, values.length);
  assert.ok(PROGRAM_OPTIONS.every(({ label }) => label.length > 0));
});

test("normalizeProgram keeps current program codes unchanged", () => {
  for (const { value } of PROGRAM_OPTIONS) assert.equal(normalizeProgram(value), value);
});

test("normalizeProgram converts legacy stored values", () => {
  assert.equal(normalizeProgram("BLISS"), "BLIS");
  assert.equal(normalizeProgram(" bliss "), "BLIS");
  assert.equal(normalizeProgram("BSIS"), "");
});

test("normalizeProgram handles empty values", () => {
  assert.equal(normalizeProgram(null), "");
  assert.equal(normalizeProgram(undefined), "");
  assert.equal(normalizeProgram("  "), "");
});

test("SDG_LIST contains all 17 goals numbered 1 to 17", () => {
  assert.equal(SDG_LIST.length, 17);
  SDG_LIST.forEach((sdg, index) => {
    assert.equal(sdg.id, index + 1);
    assert.ok(sdg.title.trim().length > 0);
  });
  assert.equal(SDG_LIST.find(({ id }) => id === 4).title, "Quality Education");
});

test("createUniqueStorageToken produces a different token every time", () => {
  const tokens = new Set(Array.from({ length: 200 }, () => createUniqueStorageToken()));
  assert.equal(tokens.size, 200);
  assert.ok([...tokens].every((token) => /^[\w-]+$/.test(token)));
});
