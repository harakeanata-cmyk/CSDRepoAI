export const APPEARANCE_OPTIONS = [
  { value: "default", label: "Default" },
  { value: "dynamic", label: "Dynamic" },
  { value: "custom", label: "Custom theme" },
  { value: "cotton-candy", label: "Cotton candy" },
  { value: "mocha", label: "Mocha" },
  { value: "green-apple", label: "Green apple" },
  { value: "lavender", label: "Lavender" },
  { value: "nord", label: "Nord" },
  { value: "monochrome", label: "Monochrome" },
];

export const DEFAULT_CUSTOM_COLORS = {
  accent: "#8a6a26",
  background: "#f6f4ef",
};

const VALID_APPEARANCES = new Set(APPEARANCE_OPTIONS.map(({ value }) => value));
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
];
const APPEARANCE_CHANGE_EVENT = "csdrepoai-appearance-change";
const HEX_COLOR_PATTERN = /^#[\da-f]{6}$/i;

export function getAppearanceStorageKey(profileId) {
  return profileId ? `csdrepoai-theme:${profileId}` : null;
}

export function readAppearance(storageKey) {
  if (!storageKey) return "default";
  const saved = localStorage.getItem(storageKey);
  if (saved === "dark") return "dynamic";
  if (saved === "light") return "default";
  return VALID_APPEARANCES.has(saved) ? saved : "default";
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

export function saveAppearance(storageKey, appearance, customColors) {
  const selectedAppearance = VALID_APPEARANCES.has(appearance) ? appearance : "default";
  const colors = {
    accent: normalizeHexColor(customColors?.accent, DEFAULT_CUSTOM_COLORS.accent),
    background: normalizeHexColor(customColors?.background, DEFAULT_CUSTOM_COLORS.background),
  };

  if (storageKey) {
    localStorage.setItem(storageKey, selectedAppearance);
    localStorage.setItem(`${storageKey}:custom-colors`, JSON.stringify(colors));
  }

  applyAppearance(selectedAppearance, colors);
  window.dispatchEvent(new CustomEvent(APPEARANCE_CHANGE_EVENT));
}

export function applyAppearance(appearance, customColors = DEFAULT_CUSTOM_COLORS) {
  const root = document.documentElement;
  const selectedAppearance = VALID_APPEARANCES.has(appearance) ? appearance : "default";
  const colors = {
    accent: normalizeHexColor(customColors?.accent, DEFAULT_CUSTOM_COLORS.accent),
    background: normalizeHexColor(customColors?.background, DEFAULT_CUSTOM_COLORS.background),
  };

  root.dataset.appearance = selectedAppearance;
  for (const property of CUSTOM_PROPERTIES) root.style.removeProperty(property);

  const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const customIsDark = getRelativeLuminance(colors.background) < 0.22;
  const isDark = selectedAppearance === "dynamic" ? systemPrefersDark : selectedAppearance === "custom" && customIsDark;
  root.dataset.theme = isDark ? "dark" : "light";

  if (selectedAppearance === "custom") {
    applyCustomColors(root, colors);
  }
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

function applyCustomColors(root, { accent, background }) {
  const isDark = getRelativeLuminance(background) < 0.22;
  const foreground = isDark ? "#f8fafc" : "#14213d";
  const accentContrast = isDark ? "#ffffff" : "#14213d";
  const surface = mixColors(background, isDark ? "#ffffff" : "#000000", isDark ? 0.06 : 0.025);

  root.style.setProperty("--ink-900", mixColors(background, foreground, 0.96));
  root.style.setProperty("--ink-800", mixColors(background, foreground, 0.82));
  root.style.setProperty("--ink-700", mixColors(background, foreground, 0.68));
  root.style.setProperty("--ink-600", mixColors(background, foreground, 0.58));
  root.style.setProperty("--ink-500", mixColors(background, foreground, 0.48));
  root.style.setProperty("--ink-300", mixColors(background, foreground, 0.3));
  root.style.setProperty("--paper", background);
  root.style.setProperty("--surface", surface);
  root.style.setProperty("--surface-sunken", mixColors(background, isDark ? "#000000" : "#14213d", 0.06));
  root.style.setProperty("--brass-700", mixColors(accent, accentContrast, 0.3));
  root.style.setProperty("--brass-600", mixColors(accent, accentContrast, 0.18));
  root.style.setProperty("--brass-500", accent);
  root.style.setProperty("--brass-300", mixColors(background, accent, 0.34));
  root.style.setProperty("--brass-200", mixColors(background, accent, 0.24));
  root.style.setProperty("--brass-100", mixColors(background, accent, 0.14));
  root.style.setProperty("--brass-50", mixColors(background, accent, 0.08));
  root.style.setProperty("--line", mixColors(background, foreground, 0.14));
  root.style.setProperty("--line-strong", mixColors(background, foreground, 0.24));
}
