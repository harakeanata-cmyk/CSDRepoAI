import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import Layout from "../components/Layout";
import { PageHeader } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import {
  APPEARANCE_OPTIONS,
  DEFAULT_CUSTOM_COLORS,
  getAppearanceStorageKey,
  readAppearance,
  readCustomColors,
  readIncreaseContrast,
  readThemeMode,
  saveIncreaseContrast,
  saveAppearance,
  subscribeToAppearanceChanges,
} from "../lib/appearance";

const APPEARANCE_PREVIEW_COLORS = {
  default: { accent: "#c39a42", paper: "#f6f4ef", surface: "#ffffff", ink: "#14213d", muted: "#57648a" },
  "cotton-candy": { accent: "#dc70aa", paper: "#fff5fb", surface: "#fffafd", ink: "#4a2d4d", muted: "#916d8e" },
  mocha: { accent: "#ac7a59", paper: "#f6f0e9", surface: "#fffdf9", ink: "#49372f", muted: "#8b7063" },
  "green-apple": { accent: "#6ca95e", paper: "#f4f8ef", surface: "#fcfff8", ink: "#263d2b", muted: "#5e815f" },
  lavender: { accent: "#9281d1", paper: "#f7f5ff", surface: "#fdfcff", ink: "#342d53", muted: "#746d9e" },
  nord: { accent: "#81aebd", paper: "#eceff4", surface: "#f8fafc", ink: "#2e3b4e", muted: "#66788c" },
  monochrome: { accent: "#000000", paper: "#ffffff", surface: "#ffffff", ink: "#050505", muted: "#4a4a4a" },
};

function getPreviewStyle(appearance, customColors, isDark) {
  const palette = appearance === "custom"
    ? {
      accent: customColors.accent || DEFAULT_CUSTOM_COLORS.accent,
      paper: customColors.background || DEFAULT_CUSTOM_COLORS.background,
      surface: "#ffffff",
      ink: "#14213d",
      muted: "#57648a",
    }
    : APPEARANCE_PREVIEW_COLORS[appearance];

  return {
    "--preview-accent": palette.accent,
    "--preview-paper": isDark ? "#111827" : palette.paper,
    "--preview-surface": isDark ? "#1f2937" : palette.surface,
    "--preview-ink": isDark ? "#f8fafc" : palette.ink,
    "--preview-muted": isDark ? "#aab6c8" : palette.muted,
  };
}

export default function Settings() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const themeKey = getAppearanceStorageKey(profile?.id);
  const [appearance, setAppearance] = useState(() => readAppearance(themeKey));
  const [themeMode, setThemeMode] = useState(() => readThemeMode(themeKey));
  const [customColors, setCustomColors] = useState(() => readCustomColors(themeKey));
  const [increaseContrast, setIncreaseContrast] = useState(() => readIncreaseContrast(themeKey));
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
  const [logoutPending, setLogoutPending] = useState(false);
  const customColorSaveRef = useRef(null);
  const customColorSaveTimerRef = useRef(null);
  const isDarkPreview = themeMode === "dark" ||
    (themeMode === "system" && systemPrefersDark);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemPreference = (event) => setSystemPrefersDark(event.matches);
    const refreshSavedAppearance = () => {
      setAppearance(readAppearance(themeKey));
      setThemeMode(readThemeMode(themeKey));
      setCustomColors(readCustomColors(themeKey));
      setIncreaseContrast(readIncreaseContrast(themeKey));
    };
    mediaQuery.addEventListener("change", updateSystemPreference);
    refreshSavedAppearance();
    const unsubscribe = subscribeToAppearanceChanges(refreshSavedAppearance);
    window.addEventListener("storage", refreshSavedAppearance);
    return () => {
      mediaQuery.removeEventListener("change", updateSystemPreference);
      window.removeEventListener("storage", refreshSavedAppearance);
      unsubscribe();
    };
  }, [themeKey]);

  useEffect(() => () => {
    if (customColorSaveTimerRef.current !== null) {
      window.clearTimeout(customColorSaveTimerRef.current);
    }
    customColorSaveRef.current?.();
  }, []);

  function chooseAppearance(nextAppearance) {
    setAppearance(nextAppearance);
    const currentThemeMode = readThemeMode(themeKey);
    setThemeMode(currentThemeMode);
    saveAppearance(themeKey, nextAppearance, customColors, currentThemeMode, increaseContrast);
  }

  function chooseIncreaseContrast(nextValue) {
    setIncreaseContrast(nextValue);
    saveIncreaseContrast(themeKey, nextValue);
  }

  function chooseCustomColor(name, value) {
    const nextColors = { ...customColors, [name]: value };
    setCustomColors(nextColors);
    const currentThemeMode = readThemeMode(themeKey);
    setThemeMode(currentThemeMode);
    customColorSaveRef.current = () => saveAppearance(themeKey, appearance, nextColors, currentThemeMode, increaseContrast);
    if (customColorSaveTimerRef.current === null) {
      customColorSaveTimerRef.current = window.setTimeout(() => {
        customColorSaveTimerRef.current = null;
        const savePendingColor = customColorSaveRef.current;
        customColorSaveRef.current = null;
        savePendingColor?.();
      }, 80);
    }
  }

  function flushCustomColorSave() {
    if (customColorSaveTimerRef.current !== null) {
      window.clearTimeout(customColorSaveTimerRef.current);
      customColorSaveTimerRef.current = null;
    }
    const savePendingColor = customColorSaveRef.current;
    customColorSaveRef.current = null;
    savePendingColor?.();
  }

  async function confirmLogout() {
    await signOut();
    navigate("/login");
  }

  return (
    <Layout>
      <PageHeader eyebrow="Preferences" title="Settings" />

      <div className="card card-pad settings-card">
        <section>
          <div>
            <h2 style={{ fontSize: 16 }}>Appearance</h2>
            <p style={{ color: "var(--ink-500)", fontSize: 12.5, marginTop: 3 }}>
              Choose a color palette. Your preferences are saved on this device for your user.
            </p>
          </div>
          <fieldset className="appearance-theme-fieldset">
            <legend>Color palette</legend>
            <div className="appearance-theme-grid" role="radiogroup" aria-label="Color palette">
              {APPEARANCE_OPTIONS.map((option) => (
                  <label className="appearance-theme-option" key={option.value}>
                    <input
                      type="radio"
                      name="appearance"
                      value={option.value}
                      checked={appearance === option.value}
                      onChange={() => chooseAppearance(option.value)}
                    />
                    <span className="appearance-theme-card">
                      <span className="appearance-theme-preview" style={getPreviewStyle(option.value, customColors, isDarkPreview)} aria-hidden="true">
                        <span className="appearance-preview-toolbar">
                          <i /><i /><i />
                        </span>
                        <span className="appearance-preview-layout">
                          <span className="appearance-preview-content">
                            <i />
                            <b />
                            <em />
                          </span>
                          <span className="appearance-preview-side" />
                        </span>
                      </span>
                      <span className="appearance-theme-copy">
                        <strong>{option.label}</strong>
                        <span>{option.description}</span>
                      </span>
                    </span>
                  </label>
              ))}
            </div>
          </fieldset>

          <section className="appearance-contrast-section" aria-labelledby="appearance-contrast-heading">
            <h3 id="appearance-contrast-heading">Contrast</h3>
            <div className="appearance-contrast-control">
              <div>
                <strong>Increase contrast</strong>
                <p>Make text and interface boundaries easier to distinguish.</p>
              </div>
              <button
                type="button"
                className="appearance-contrast-switch"
                role="switch"
                aria-checked={increaseContrast}
                aria-label="Increase contrast"
                onClick={() => chooseIncreaseContrast(!increaseContrast)}
              >
                <span>{increaseContrast ? "On" : "Off"}</span>
                <i aria-hidden="true" />
              </button>
            </div>
          </section>
          {appearance === "custom" && (
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginTop: 16 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                Accent color
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={customColors.accent || DEFAULT_CUSTOM_COLORS.accent}
                  onChange={(event) => chooseCustomColor("accent", event.target.value)}
                  onBlur={flushCustomColorSave}
                  style={{ width: 72, height: 38, padding: 3, border: "1px solid var(--line-strong)", borderRadius: "var(--radius-sm)", background: "var(--surface)" }}
                />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                Background color
                <input
                  type="color"
                  aria-label="Custom background color"
                  value={customColors.background || DEFAULT_CUSTOM_COLORS.background}
                  onChange={(event) => chooseCustomColor("background", event.target.value)}
                  onBlur={flushCustomColorSave}
                  style={{ width: 72, height: 38, padding: 3, border: "1px solid var(--line-strong)", borderRadius: "var(--radius-sm)", background: "var(--surface)" }}
                />
              </label>
            </div>
          )}
        </section>

        <div style={{ borderTop: "1px solid var(--line)", margin: "20px 0" }} />

        <section style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ fontSize: 16 }}>Account</h2>
            <p style={{ color: "var(--ink-500)", fontSize: 12.5, marginTop: 3 }}>Sign out of this session</p>
          </div>
          <button type="button" className="btn btn-danger" onClick={() => setLogoutPending(true)}>
            <LogOut size={14} /> Log out
          </button>
        </section>
      </div>

      {logoutPending && (
        <div
          className="logout-dialog-backdrop"
          role="presentation"
          onClick={() => setLogoutPending(false)}
        >
          <div
            className="logout-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="settings-logout-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="logout-dialog-icon">
              <LogOut size={18} />
            </div>
            <div>
              <h2 id="settings-logout-title">Are you sure you want to log out?</h2>
              <p>Your current session will be ended.</p>
            </div>
            <div className="logout-dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => setLogoutPending(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmLogout}>
                Yes, log out
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
