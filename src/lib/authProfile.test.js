import test from "node:test";
import assert from "node:assert/strict";
import { buildProfileState } from "./authProfile.js";

test("buildProfileState returns null when nobody is signed in", () => {
  assert.equal(buildProfileState(null), null);
  assert.equal(buildProfileState(undefined, { id: "x" }), null);
});

test("buildProfileState prefers the database profile over sign-up metadata", () => {
  const user = {
    id: "u-1",
    email: "user@ndmu.edu.ph",
    user_metadata: { first_name: "Meta", last_name: "Name", role: "faculty" },
  };
  const profile = buildProfileState(user, {
    id: "u-1",
    email: "user@ndmu.edu.ph",
    first_name: "Juan",
    middle_name: "Santos",
    last_name: "Dela Cruz",
    role: "student",
    student_number: "2021-0001",
    program: "BSIT",
    is_active: true,
  });

  assert.equal(profile.first_name, "Juan");
  assert.equal(profile.last_name, "Dela Cruz");
  assert.equal(profile.role, "student");
  assert.equal(profile.student_number, "2021-0001");
  assert.equal(profile.program, "BSIT");
  assert.equal(profile.full_name, "Juan Santos Dela Cruz");
});

test("buildProfileState falls back to sign-up metadata when no profile row exists", () => {
  const profile = buildProfileState({
    id: "u-2",
    email: "faculty@ndmu.edu.ph",
    user_metadata: { first_name: "Ana", last_name: "Reyes", suffix: "Jr.", role: "faculty" },
  });

  assert.equal(profile.id, "u-2");
  assert.equal(profile.email, "faculty@ndmu.edu.ph");
  assert.equal(profile.role, "faculty");
  assert.equal(profile.full_name, "Ana Reyes Jr.");
  assert.equal(profile.student_number, null);
});

test("buildProfileState uses the stored full name when one is given", () => {
  const profile = buildProfileState({ id: "u-3" }, { full_name: "Custom Display Name", first_name: "A", last_name: "B" });
  assert.equal(profile.full_name, "Custom Display Name");
});

test("buildProfileState recognizes the built-in admin email", () => {
  const profile = buildProfileState({ id: "a-1", email: " Admin@CSDRepoAI.com " });
  assert.equal(profile.role, "admin");
});

test("buildProfileState leaves the role empty for an unknown user", () => {
  assert.equal(buildProfileState({ id: "u-4", email: "someone@gmail.com" }).role, null);
});

test("buildProfileState treats accounts as active unless the profile says otherwise", () => {
  assert.equal(buildProfileState({ id: "u-5" }).is_active, true);
  assert.equal(buildProfileState({ id: "u-5" }, { is_active: true }).is_active, true);
  assert.equal(buildProfileState({ id: "u-5" }, { is_active: false }).is_active, false);
});
