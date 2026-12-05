import test from "node:test";
import assert from "node:assert/strict";
import { generatePassword } from "./generatePassword.js";

test("generates passwords with requested length and required character classes", () => {
  const password = generatePassword(16);

  assert.equal(password.length, 16);
  assert.match(password, /[A-Z]/);
  assert.match(password, /[a-z]/);
  assert.match(password, /[2-9]/);
  assert.match(password, /[^A-Za-z0-9]/);
  assert.doesNotMatch(password, /[0O1lI]/);
});
