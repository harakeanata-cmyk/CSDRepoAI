export const APPEARANCE_OPTIONS = [
  { value: "default", label: "Default", description: "Warm paper with a brass accent." },
  { value: "custom", label: "Custom", description: "Use your own accent and background colors." },
  { value: "cotton-candy", label: "Cotton candy", description: "A soft pink palette." },
  { value: "mocha", label: "Mocha", description: "A warm, earthy palette." },
  { value: "green-apple", label: "Green apple", description: "A calm green palette." },
  { value: "lavender", label: "Lavender", description: "A gentle violet palette." },
  { value: "nord", label: "Nord", description: "Cool blue-gray tones." },
  { value: "monochrome", label: "Monochrome", description: "A simple black and white palette." },
];

export const THEME_MODE_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Night mode" },
  { value: "system", label: "Use system setting" },
];

export const DEFAULT_CUSTOM_COLORS = {
  accent: "#8a6a26",
  background: "#f6f4ef",
};

const VALID_APPEARANCES = new Set(APPEARANCE_OPTIONS.map(({ value }) => value));
const VALID_THEME_MODES = new Set(THEME_MODE_OPTIONS.map(({ value }) => value));
const CUSTOM_PROPERTIES = [
  "--ink-900",
  "--ink-800",
  "--ink-700",
  "--ink-600",
  "--ink-500",
  "--ink-300",
  "--paper",
  "--surface",
  "--surface-sunken",
  "--brass-700",
  "--brass-600",
  "--brass-500",
  "--brass-300",
  "--brass-200",
  "--brass-100",
  "--brass-50",
  "--line",
  "--line-strong",
  "--brass-on-accent",
  "--brass-on-accent-hover",
  "--brass-on-accent-primary",
];
const APPEARANCE_CHANGE_EVENT = "csdrepoai-appearance-change";
const HEX_COLOR_PATTERN = /^#[\da-f]{6}$/i;
const MIN_TEXT_CONTRAST = 4.6;

export function getAppearanceStorageKey(profileId) {
  return profileId ? `csdrepoai-theme:${profileId}` : null;
}

export function readAppearance(storageKey) {
  if (!storageKey) return "default";
  const saved = localStorage.getItem(storageKey);
  return VALID_APPEARANCES.has(saved) ? saved : "default";
}

export function readThemeMode(storageKey) {
  if (!storageKey) return "light";
  const savedMode = localStorage.getItem(`${storageKey}:mode`);
  if (VALID_THEME_MODES.has(savedMode)) return savedMode;

  const previousValue = localStorage.getItem(storageKey);
  if (previousValue === "dark") return "dark";
  if (previousValue === "dynamic") return "system";
  return "light";
}

export function readIncreaseContrast(storageKey) {
  return Boolean(storageKey && localStorage.getItem(`${storageKey}:contrast`) === "true");
}

export function readCustomColors(storageKey) {
  if (!storageKey) return { ...DEFAULT_CUSTOM_COLORS };
  const saved = localStorage.getItem(`${storageKey}:custom-colors`);
  if (!saved) return { ...DEFAULT_CUSTOM_COLORS };

  try {
    const colors = JSON.parse(saved);
    return {
      accent: HEX_COLOR_PATTERN.test(colors.accent) ? colors.accent : DEFAULT_CUSTOM_COLORS.accent,
      background: HEX_COLOR_PATTERN.test(colors.background) ? colors.background : DEFAULT_CUSTOM_COLORS.background,
    };
  } catch {
    return { ...DEFAULT_CUSTOM_COLORS };
  }
}

export function saveAppearance(
  storageKey,
  appearance,
  customColors,
  themeMode = readThemeMode(storageKey),
  increaseContrast = readIncreaseContrast(storageKey)
) {
  const selectedAppearance = VALID_APPEARANCES.has(appearance) ? appearance : "default";
  const selectedThemeMode = VALID_THEME_MODES.has(themeMode) ? themeMode : "light";
  const selectedIncreaseContrast = Boolean(increaseContrast);
  const colors = {
    accent: normalizeHexColor(customColors?.accent, DEFAULT_CUSTOM_COLORS.accent),
    background: normalizeHexColor(customColors?.background, DEFAULT_CUSTOM_COLORS.background),
  };

  if (storageKey) {
    localStorage.setItem(storageKey, selectedAppearance);
    localStorage.setItem(`${storageKey}:custom-colors`, JSON.stringify(colors));
    localStorage.setItem(`${storageKey}:mode`, selectedThemeMode);
    localStorage.setItem(`${storageKey}:contrast`, String(selectedIncreaseContrast));
  }

  const isDark = applyAppearance(selectedAppearance, colors, selectedThemeMode, selectedIncreaseContrast);
  window.dispatchEvent(new CustomEvent(APPEARANCE_CHANGE_EVENT));
  return isDark;
}

export function saveThemeMode(storageKey, themeMode) {
  return saveAppearance(
    storageKey,
    readAppearance(storageKey),
    readCustomColors(storageKey),
    themeMode,
    readIncreaseContrast(storageKey)
  );
}

export function saveIncreaseContrast(storageKey, increaseContrast) {
  return saveAppearance(
    storageKey,
    readAppearance(storageKey),
    readCustomColors(storageKey),
    readThemeMode(storageKey),
    increaseContrast
  );
}

export function applyAppearance(
  appearance,
  customColors = DEFAULT_CUSTOM_COLORS,
  themeMode = "light",
  increaseContrast = false
) {
  const root = document.documentElement;
  const selectedAppearance = VALID_APPEARANCES.has(appearance) ? appearance : "default";
  const selectedThemeMode = VALID_THEME_MODES.has(themeMode) ? themeMode : "light";
  const colors = {
    accent: normalizeHexColor(customColors?.accent, DEFAULT_CUSTOM_COLORS.accent),
    background: normalizeHexColor(customColors?.background, DEFAULT_CUSTOM_COLORS.background),
  };

  root.dataset.appearance = selectedAppearance;
  for (const property of CUSTOM_PROPERTIES) root.style.removeProperty(property);

  const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = selectedThemeMode === "dark" || (selectedThemeMode === "system" && systemPrefersDark);
  root.dataset.theme = isDark ? "dark" : "light";
  root.dataset.contrast = increaseContrast ? "high" : "normal";

  if (selectedAppearance === "custom") {
    applyCustomColors(root, colors, isDark);
  } else if (isDark && selectedAppearance !== "default") {
    applyDarkPalette(root);
  }
  applyAccessibleTextColors(root, isDark, increaseContrast);
  return isDark;
}

export function subscribeToAppearanceChanges(listener) {
  window.addEventListener(APPEARANCE_CHANGE_EVENT, listener);
  return () => window.removeEventListener(APPEARANCE_CHANGE_EVENT, listener);
}

function normalizeHexColor(color, fallback) {
  return typeof color === "string" && HEX_COLOR_PATTERN.test(color) ? color : fallback;
}

function getRelativeLuminance(hexColor) {
  const channels = hexColor.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255);
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function mixColors(first, second, secondWeight) {
  const firstChannels = first.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16));
  const secondChannels = second.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16));
  const mixed = firstChannels.map((channel, index) =>
    Math.round(channel * (1 - secondWeight) + secondChannels[index] * secondWeight)
  );
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function getContrastRatio(first, second) {
  const luminances = [getRelativeLuminance(first), getRelativeLuminance(second)].sort((a, b) => b - a);
  return (luminances[0] + 0.05) / (luminances[1] + 0.05);
}

function getHexProperty(style, property) {
  const color = style.getPropertyValue(property).trim();
  return HEX_COLOR_PATTERN.test(color) ? color : null;
}

function ensureContrast(color, backgrounds, target, minimumContrast = MIN_TEXT_CONTRAST) {
  if (backgrounds.every((background) => getContrastRatio(color, background) >= minimumContrast)) {
    return color;
  }

  let lower = 0;
  let upper = 1;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const amount = (lower + upper) / 2;
    const candidate = mixColors(color, target, amount);
    if (backgrounds.every((background) => getContrastRatio(candidate, background) >= minimumContrast)) {
      upper = amount;
    } else {
      lower = amount;
    }
  }
  return mixColors(color, target, upper);
}

function getAccessibleForeground(background) {
  return getContrastRatio("#000000", background) >= getContrastRatio("#ffffff", background)
    ? "#000000"
    : "#ffffff";
}

function applyAccessibleTextColors(root, isDark, increaseContrast) {
  const style = getComputedStyle(root);
  const backgrounds = [
    "--paper",
    "--surface",
    "--surface-sunken",
    "--brass-50",
    "--brass-100",
  ].map((property) => getHexProperty(style, property)).filter(Boolean);
  const target = isDark ? "#ffffff" : "#000000";
  const minimumContrast = increaseContrast ? 7 : MIN_TEXT_CONTRAST;
  const textProperties = [
    "--ink-900",
    "--ink-800",
    "--ink-700",
    "--ink-600",
    "--ink-500",
    "--ink-300",
    "--brass-700",
    "--brass-600",
    "--brass-500",
  ];

  for (const property of textProperties) {
    const color = getHexProperty(style, property);
    if (color) root.style.setProperty(property, ensureContrast(color, backgrounds, target, minimumContrast));
  }

  if (increaseContrast) {
    const surfaceBackgrounds = ["--paper", "--surface"]
      .map((property) => getHexProperty(style, property))
      .filter(Boolean);
    for (const property of ["--line", "--line-strong"]) {
      const color = getHexProperty(style, property);
      if (color) root.style.setProperty(property, ensureContrast(color, surfaceBackgrounds, target, 3));
    }
  }

  const updatedStyle = getComputedStyle(root);
  const brass500 = getHexProperty(updatedStyle, "--brass-500");
  const brass600 = getHexProperty(updatedStyle, "--brass-600");
  const brass700 = getHexProperty(updatedStyle, "--brass-700");
  if (brass500) root.style.setProperty("--brass-on-accent-primary", getAccessibleForeground(brass500));
  if (brass600) root.style.setProperty("--brass-on-accent", getAccessibleForeground(brass600));
  if (brass700) root.style.setProperty("--brass-on-accent-hover", getAccessibleForeground(brass700));
}

function applyDarkPalette(root) {
  const palette = getComputedStyle(root);
  const accent = normalizeHexColor(palette.getPropertyValue("--brass-500").trim(), "#c39a42");
  const paper = normalizeHexColor(palette.getPropertyValue("--paper").trim(), "#f6f4ef");
  const surface = normalizeHexColor(palette.getPropertyValue("--surface").trim(), "#ffffff");
  const sunken = normalizeHexColor(palette.getPropertyValue("--surface-sunken").trim(), "#f1efe8");
  // Keep the selected palette visible in night mode. A very small tint made
  // every dark palette look almost identical on the page.
  const darkPaper = mixColors("#0f172a", paper, 0.22);
  const darkSurface = mixColors("#1e293b", surface, 0.2);

  root.style.setProperty("--ink-900", mixColors("#f8fafc", accent, 0.04));
  root.style.setProperty("--ink-800", mixColors("#e2e8f0", accent, 0.06));
  root.style.setProperty("--ink-700", mixColors("#cbd5e1", accent, 0.08));
  root.style.setProperty("--ink-600", mixColors("#b6c2d5", accent, 0.1));
  root.style.setProperty("--ink-500", mixColors("#94a3b8", accent, 0.1));
  root.style.setProperty("--ink-300", mixColors("#64748b", accent, 0.12));
  root.style.setProperty("--paper", darkPaper);
  root.style.setProperty("--surface", darkSurface);
  root.style.setProperty("--surface-sunken", mixColors("#111c2d", sunken, 0.2));
  root.style.setProperty("--brass-50", mixColors(darkPaper, accent, 0.12));
  root.style.setProperty("--brass-100", mixColors(darkPaper, accent, 0.2));
  root.style.setProperty("--brass-200", mixColors(darkSurface, accent, 0.26));
  root.style.setProperty("--brass-300", mixColors(darkSurface, accent, 0.36));
  root.style.setProperty("--line", mixColors("#334155", accent, 0.12));
  root.style.setProperty("--line-strong", mixColors("#475569", accent, 0.16));
}

function applyCustomColors(root, { accent, background }, isDark) {
  const backgroundIsDark = getRelativeLuminance(background) < 0.22;
  const resolvedBackground = backgroundIsDark === isDark
    ? background
    : mixColors(isDark ? "#0f172a" : "#f6f4ef", background, 0.12);
  const foreground = isDark ? "#f8fafc" : "#14213d";
  const accentContrast = isDark ? "#ffffff" : "#14213d";
  const surface = mixColors(resolvedBackground, isDark ? "#ffffff" : "#000000", isDark ? 0.06 : 0.025);

  root.style.setProperty("--ink-900", mixColors(resolvedBackground, foreground, 0.96));
  root.style.setProperty("--ink-800", mixColors(resolvedBackground, foreground, 0.82));
  root.style.setProperty("--ink-700", mixColors(resolvedBackground, foreground, 0.68));
  root.style.setProperty("--ink-600", mixColors(resolvedBackground, foreground, 0.58));
  root.style.setProperty("--ink-500", mixColors(resolvedBackground, foreground, 0.48));
  root.style.setProperty("--ink-300", mixColors(resolvedBackground, foreground, 0.3));
  root.style.setProperty("--paper", resolvedBackground);
  root.style.setProperty("--surface", surface);
  root.style.setProperty("--surface-sunken", mixColors(resolvedBackground, isDark ? "#000000" : "#14213d", 0.06));
  root.style.setProperty("--brass-700", mixColors(accent, accentContrast, 0.3));
  root.style.setProperty("--brass-600", mixColors(accent, accentContrast, 0.18));
  root.style.setProperty("--brass-500", accent);
  root.style.setProperty("--brass-300", mixColors(resolvedBackground, accent, 0.34));
  root.style.setProperty("--brass-200", mixColors(resolvedBackground, accent, 0.24));
  root.style.setProperty("--brass-100", mixColors(resolvedBackground, accent, 0.14));
  root.style.setProperty("--brass-50", mixColors(resolvedBackground, accent, 0.08));
  root.style.setProperty("--line", mixColors(resolvedBackground, foreground, 0.14));
  root.style.setProperty("--line-strong", mixColors(resolvedBackground, foreground, 0.24));
}
