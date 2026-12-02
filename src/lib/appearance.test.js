import test from "node:test";
import assert from "node:assert/strict";
import { applyAppearance, readAppearance, readThemeMode } from "./appearance.js";

test("migrates existing night and dynamic preferences without losing palette selections", () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const storageKey = "csdrepoai-theme:user-1";

  values.set(storageKey, "dark");
  assert.equal(readAppearance(storageKey), "default");
  assert.equal(readThemeMode(storageKey), "dark");

  values.set(storageKey, "dynamic");
  assert.equal(readAppearance(storageKey), "default");
  assert.equal(readThemeMode(storageKey), "system");

  values.set(storageKey, "lavender");
  assert.equal(readAppearance(storageKey), "lavender");
  assert.equal(readThemeMode(storageKey), "light");
});

test("keeps a selected palette's accent when applying night mode", () => {
  const values = {};
  const root = {
    dataset: {},
    style: {
      removeProperty: (property) => delete values[property],
      setProperty: (property, value) => { values[property] = value; },
    },
  };
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const previousGetComputedStyle = globalThis.getComputedStyle;

  globalThis.document = { documentElement: root };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.getComputedStyle = () => ({
    getPropertyValue: (property) => ({
      "--brass-500": "#9281d1",
      "--paper": "#f7f5ff",
      "--surface": "#fdfcff",
      "--surface-sunken": "#eeebf9",
    })[property] || "",
  });

  try {
    assert.equal(applyAppearance("lavender", undefined, "dark"), true);
    assert.equal(root.dataset.theme, "dark");
    assert.notEqual(values["--paper"], "#f7f5ff");
    assert.equal(values["--brass-500"], undefined);
  } finally {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
    globalThis.getComputedStyle = previousGetComputedStyle;
  }
});
