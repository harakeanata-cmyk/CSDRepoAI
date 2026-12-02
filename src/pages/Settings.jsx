import { useEffect, useState } from "react";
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
  readThemeMode,
  saveAppearance,
  saveThemeMode,
  THEME_MODE_OPTIONS,
} from "../lib/appearance";

export default function Settings() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const themeKey = getAppearanceStorageKey(profile?.id);
  const [appearance, setAppearance] = useState(() => readAppearance(themeKey));
  const [themeMode, setThemeMode] = useState(() => readThemeMode(themeKey));
  const [customColors, setCustomColors] = useState(() => readCustomColors(themeKey));
  const [logoutPending, setLogoutPending] = useState(false);

  useEffect(() => {
    setAppearance(readAppearance(themeKey));
    setThemeMode(readThemeMode(themeKey));
    setCustomColors(readCustomColors(themeKey));
  }, [themeKey]);

  function chooseAppearance(nextAppearance) {
    setAppearance(nextAppearance);
    saveAppearance(themeKey, nextAppearance, customColors, themeMode);
  }

  function chooseThemeMode(nextThemeMode) {
    setThemeMode(nextThemeMode);
    saveThemeMode(themeKey, nextThemeMode);
  }

  function chooseCustomColor(name, value) {
    const nextColors = { ...customColors, [name]: value };
    setCustomColors(nextColors);
    saveAppearance(themeKey, appearance, nextColors, themeMode);
  }

  async function confirmLogout() {
    await signOut();
    navigate("/login");
  }

  return (
    <Layout>
      <PageHeader eyebrow="Preferences" title="Settings" />

      <div className="card card-pad" style={{ maxWidth: 720 }}>
        <section>
          <div>
            <h2 style={{ fontSize: 16 }}>Appearance</h2>
            <p style={{ color: "var(--ink-500)", fontSize: 12.5, marginTop: 3 }}>
              Choose a color palette and light or night mode separately. Your preferences are saved on this device for your user.
            </p>
          </div>
          <label htmlFor="appearance-choice" style={{ display: "block", marginTop: 16, fontWeight: 600, fontSize: 12.5 }}>
            Color palette
          </label>
          <select
            id="appearance-choice"
            className="input"
            value={appearance}
            onChange={(event) => chooseAppearance(event.target.value)}
            style={{ display: "block", maxWidth: 360, marginTop: 6 }}
          >
            {APPEARANCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <label htmlFor="theme-mode-choice" style={{ display: "block", marginTop: 16, fontWeight: 600, fontSize: 12.5 }}>
            Theme mode
          </label>
          <select
            id="theme-mode-choice"
            className="input"
            value={themeMode}
            onChange={(event) => chooseThemeMode(event.target.value)}
            style={{ display: "block", maxWidth: 360, marginTop: 6 }}
          >
            {THEME_MODE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          {themeMode === "system" && (
            <p style={{ color: "var(--ink-500)", fontSize: 12.5, marginTop: 8 }}>
              Follows your device’s light or dark appearance and updates when it changes.
            </p>
          )}
          {appearance === "custom" && (
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginTop: 16 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                Accent color
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={customColors.accent || DEFAULT_CUSTOM_COLORS.accent}
                  onChange={(event) => chooseCustomColor("accent", event.target.value)}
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
