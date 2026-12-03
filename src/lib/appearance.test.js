import test from "node:test";
import assert from "node:assert/strict";
import { applyAppearance, readAppearance, readIncreaseContrast, readThemeMode } from "./appearance.js";

function contrastRatio(first, second) {
  function luminance(hex) {
    const channels = hex.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    );
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }

  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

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
  values.set(`${storageKey}:contrast`, "true");
  assert.equal(readIncreaseContrast(storageKey), true);
  values.set(`${storageKey}:contrast`, "false");
  assert.equal(readIncreaseContrast(storageKey), false);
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
    getPropertyValue: (property) => values[property] || ({
      "--brass-700": "#6654a4",
      "--brass-600": "#7967bd",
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
    assert.notEqual(values["--brass-500"], "#f0c96b");
    const backgrounds = ["--paper", "--surface", "--surface-sunken", "--brass-50", "--brass-100"];
    const text = ["--ink-900", "--ink-800", "--ink-700", "--ink-600", "--ink-500", "--ink-300", "--brass-700", "--brass-600", "--brass-500"];
    for (const textColor of text) {
      for (const background of backgrounds) {
        assert.ok(contrastRatio(values[textColor], values[background]) >= 4.6, `${textColor} must contrast with ${background}`);
      }
    }
    assert.ok(contrastRatio(values["--brass-on-accent-primary"], values["--brass-500"]) >= 4.6);
    assert.ok(contrastRatio(values["--brass-on-accent"], values["--brass-600"]) >= 4.6);
    assert.ok(contrastRatio(values["--brass-on-accent-hover"], values["--brass-700"]) >= 4.6);
  } finally {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
    globalThis.getComputedStyle = previousGetComputedStyle;
  }
});

test("clears dark palette overrides when returning to the light login appearance", () => {
  const values = {};
  const palette = {
    "--ink-900": "#14213d",
    "--ink-800": "#1c2c4d",
    "--ink-700": "#2a3b60",
    "--ink-600": "#3f4d71",
    "--ink-500": "#57648a",
    "--ink-300": "#8791ac",
    "--paper": "#f6f4ef",
    "--surface": "#ffffff",
    "--surface-sunken": "#f1efe8",
    "--brass-700": "#8a6a26",
    "--brass-600": "#a9812e",
    "--brass-500": "#c39a42",
    "--brass-300": "#e3d0a6",
    "--brass-200": "#eadcba",
    "--brass-100": "#f1e6c8",
    "--brass-50": "#f8f2e2",
    "--line": "#e3ded0",
    "--line-strong": "#cfc8b4",
  };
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
    getPropertyValue: (property) => values[property] || palette[property] || "",
  });

  try {
    applyAppearance("lavender", undefined, "dark");
    assert.ok(values["--paper"]);
    assert.ok(values["--surface"]);

    applyAppearance("default", undefined, "light");

    assert.equal(root.dataset.theme, "light");
    assert.equal(root.dataset.appearance, "default");
    assert.equal(root.dataset.contrast, "normal");
    assert.equal(values["--paper"], undefined);
    assert.equal(values["--surface"], undefined);
    assert.equal(values["--surface-sunken"], undefined);
    assert.equal(values["--line"], undefined);
  } finally {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
    globalThis.getComputedStyle = previousGetComputedStyle;
  }
});

test("raises low-contrast theme text and button labels to readable contrast", () => {
  const values = {};
  const palette = {
    "--ink-900": "#263d2b",
    "--ink-800": "#35543b",
    "--ink-700": "#466b4d",
    "--ink-600": "#5e815f",
    "--ink-500": "#708d6c",
    "--ink-300": "#a8bda2",
    "--paper": "#f4f8ef",
    "--surface": "#fcfff8",
    "--surface-sunken": "#e9f0e2",
    "--brass-700": "#397044",
    "--brass-600": "#4e8a52",
    "--brass-500": "#6ca95e",
    "--brass-300": "#a8cd91",
    "--brass-200": "#bfdaa9",
    "--brass-100": "#d8e9ca",
    "--brass-50": "#edf5e6",
    "--line": "#dce7d5",
    "--line-strong": "#c3d4b8",
  };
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
    getPropertyValue: (property) => values[property] || palette[property] || "",
  });

  try {
    applyAppearance("green-apple", undefined, "light");
    for (const text of ["--ink-900", "--ink-800", "--ink-700", "--ink-600", "--ink-500", "--ink-300", "--brass-700", "--brass-600", "--brass-500"]) {
      for (const background of ["--paper", "--surface", "--surface-sunken", "--brass-50", "--brass-100"]) {
        assert.ok(contrastRatio(values[text], palette[background]) >= 4.6, `${text} must contrast with ${background}`);
      }
    }
    assert.ok(contrastRatio(values["--brass-on-accent-primary"], values["--brass-500"]) >= 4.6);
    assert.ok(contrastRatio(values["--brass-on-accent"], values["--brass-600"]) >= 4.6);
    assert.ok(contrastRatio(values["--brass-on-accent-hover"], values["--brass-700"]) >= 4.6);

    applyAppearance("green-apple", undefined, "light", true);
    assert.equal(root.dataset.contrast, "high");
    for (const text of ["--ink-900", "--ink-800", "--ink-700", "--ink-600", "--ink-500", "--ink-300", "--brass-700", "--brass-600", "--brass-500"]) {
      for (const background of ["--paper", "--surface", "--surface-sunken", "--brass-50", "--brass-100"]) {
        assert.ok(contrastRatio(values[text], palette[background]) >= 7, `${text} must have high contrast with ${background}`);
      }
    }
    for (const line of ["--line", "--line-strong"]) {
      for (const background of ["--paper", "--surface"]) {
        assert.ok(contrastRatio(values[line], palette[background]) >= 3, `${line} must contrast with ${background}`);
      }
    }
    assert.ok(contrastRatio(values["--brass-on-accent-primary"], values["--brass-500"]) >= 7);
    assert.ok(contrastRatio(values["--brass-on-accent"], values["--brass-600"]) >= 7);
    assert.ok(contrastRatio(values["--brass-on-accent-hover"], values["--brass-700"]) >= 7);
  } finally {
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
    globalThis.getComputedStyle = previousGetComputedStyle;
  }
});
