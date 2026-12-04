import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Moon, ShieldAlert, Sun, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { validatePassword } from "../lib/authValidation";
import { applyAppearance } from "../lib/appearance";
import { Field } from "../components/ui";

export default function Login() {
  const { signIn, signInWithGoogle, handleRecoveryLink, updatePassword, resetPassword, signOut, recoverySession, session, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form, setForm] = useState({
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryActive, setRecoveryActive] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showResetPrompt, setShowResetPrompt] = useState(false);
  const [failedLoginAttempts, setFailedLoginAttempts] = useState(0);
  const [lockoutStage, setLockoutStage] = useState(0);
  const [loginLockedUntil, setLoginLockedUntil] = useState(0);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [themeMode, setThemeMode] = useState("light");
  const [authNotice, setAuthNotice] = useState("");
  const [deactivatedNotice, setDeactivatedNotice] = useState(false);

  useEffect(() => {
    // Supabase sends OAuth failures back as ?error=...&error_code=...
    // (or in the hash for the implicit flow). Surface them instead of
    // silently showing the login form, and strip them from the URL.
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const errorCode = searchParams.get("error_code") || hashParams.get("error_code");
    const errorDescription = searchParams.get("error_description") || hashParams.get("error_description");
    if (!errorCode && !errorDescription && !searchParams.get("error")) return;

    setAuthNotice(errorCode === "bad_oauth_state"
      ? "Google sign-in session expired or could not be verified. Please click \"Continue with Google\" again and finish signing in within a few minutes."
      : errorDescription || "Sign-in failed. Please try again.");

    const nextParams = new URLSearchParams(searchParams);
    ["error", "error_code", "error_description"].forEach((key) => nextParams.delete(key));
    if (hashParams.get("error") || hashParams.get("error_code")) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const authError = searchParams.get("auth_error");
    if (!authError) return;

    if (authError === "google-unregistered") {
      setAuthNotice("This Google account is not registered in CSDRepoAI. Please use an account already registered or contact an administrator.");
    } else if (authError === "account-deactivated") {
      setDeactivatedNotice(true);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("auth_error");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    applyAppearance("default", undefined, themeMode, false);
  }, [themeMode]);

  useEffect(() => {
    let mounted = true;

    async function processRecoveryLink() {
      const result = await handleRecoveryLink();
      if (!mounted) return;

      if (result?.handled && !result.error) {
        setRecoveryActive(true);
        setInfo("Your password reset link is active. Please choose a new password.");
        setError("");
      } else if (result?.handled && result.error) {
        setRecoveryActive(false);
        setError(result.friendlyError || "The password reset link is invalid or has expired.");
      }

      if (!result?.handled && !authLoading && session?.user && !recoverySession) {
        navigate("/redirect", { replace: true });
      }
    }

    processRecoveryLink();

    if (recoverySession) {
      setRecoveryActive(true);
      setInfo("Your password reset link is active. Please choose a new password.");
      setError("");
    }

    return () => {
      mounted = false;
    };
  }, [authLoading, handleRecoveryLink, navigate, recoverySession, session]);

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
    }

    function handleOffline() {
      setIsOnline(false);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!loginLockedUntil) {
      setLockoutRemaining(0);
      return undefined;
    }

    function updateRemaining() {
      const remaining = Math.max(0, loginLockedUntil - Date.now());
      setLockoutRemaining(remaining);
      if (remaining === 0) {
        setLoginLockedUntil(0);
        setFailedLoginAttempts(0);
      }
    }

    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [loginLockedUntil]);

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  function selectTheme(mode) {
    setThemeMode(mode);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!isOnline) {
      setError("No internet connection. Please connect to the internet and try again.");
      return;
    }

    if (showResetPrompt) {
      if (!form.email) {
        setError("Please enter your email so we can send the reset link.");
        return;
      }

      setLoading(true);
      const result = await resetPassword(form.email);
      setLoading(false);

      // Keep the same response for known and unknown addresses, including provider errors.
      setInfo("If an account exists for that email, password reset instructions have been sent.");
      setShowResetPrompt(false);
      return;
    }

    if (recoveryActive) {
      if (newPassword !== confirmNewPassword) {
        setError("Passwords do not match.");
        return;
      }

      const passwordCheck = validatePassword(newPassword);
      if (!passwordCheck.ok) {
        setError(passwordCheck.message);
        return;
      }

      setLoading(true);
      const result = await updatePassword(newPassword);
      setLoading(false);

      if (result.error) {
        setError(result.friendlyError || result.error.message);
        return;
      }

      setNewPassword("");
      setConfirmNewPassword("");
      setForm((current) => ({ ...current, password: "" }));
      setRecoveryActive(false);
      await signOut();
      setResetComplete(true);
      setError("");
      setInfo("");
      return;
    }

    if (loginLockedUntil > Date.now()) {
      setError(`Too many incorrect password attempts. Please wait ${formatLockoutTime(lockoutRemaining)} before trying again.`);
      return;
    }

    setLoading(true);

    const result = await signIn(form.email, form.password);

    setLoading(false);

    if (result.error) {
      if (result.friendlyError && !result.friendlyError.includes("email or password")) {
        setError(result.friendlyError);
        return;
      }
      const nextAttempt = failedLoginAttempts + 1;
      setFailedLoginAttempts(nextAttempt);
      if (nextAttempt <= 5) {
        setError(`Incorrect email or password. You have ${5 - nextAttempt} attempt${5 - nextAttempt === 1 ? "" : "s"} remaining before a temporary login warning.`);
        return;
      }

      const lockoutSeconds = lockoutStage === 0 ? 30 : lockoutStage === 1 ? 60 : 180;
      setLockoutStage((stage) => Math.min(stage + 1, 2));
      setLoginLockedUntil(Date.now() + lockoutSeconds * 1000);
      setError(`Too many incorrect password attempts. Login is paused for ${formatLockoutTime(lockoutSeconds * 1000)}.`);
      return;
    }

    setFailedLoginAttempts(0);
    setLockoutStage(0);
    setLoginLockedUntil(0);
    navigate("/redirect");
  }

  async function handleGoogleSignIn() {
    setError("");
    setInfo("");
    setAuthNotice("");

    if (!isOnline) {
      setError("No internet connection. Please connect to the internet and try again.");
      return;
    }

    setLoading(true);
    const result = await signInWithGoogle();
    setLoading(false);
    if (result.error) setError(result.friendlyError || result.error.message);
  }

  function formatLockoutTime(milliseconds) {
    const seconds = Math.max(1, Math.ceil(milliseconds / 1000));
    if (seconds >= 60) return `${Math.ceil(seconds / 60)} minute${Math.ceil(seconds / 60) === 1 ? "" : "s"}`;
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }

  return (
    <div className="auth-shell">
      {deactivatedNotice && (
        <div className="auth-modal-backdrop" onClick={() => setDeactivatedNotice(false)}>
          <div
            className="auth-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="deactivated-title"
            aria-describedby="deactivated-message"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="auth-modal-icon" aria-hidden="true">
              <ShieldAlert size={24} />
            </div>
            <h2 id="deactivated-title">Account Deactivated</h2>
            <p id="deactivated-message">
              An administrator has deactivated your account, so you have been signed out. Please contact an administrator to reactivate it.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => setDeactivatedNotice(false)} autoFocus>
              OK
            </button>
          </div>
        </div>
      )}
      {authNotice && (
        <div className="auth-toast" role="alert">
          <span>{authNotice}</span>
          <button type="button" onClick={() => setAuthNotice("")} aria-label="Dismiss notification">
            <X size={17} />
          </button>
        </div>
      )}
      <header className="auth-topbar">
        <div className="auth-topbar-brand">
          <img src="/logo.png" alt="" className="auth-topbar-logo" />
          <span>Notre Dame of Marbel<br />University</span>
        </div>
        <span className="auth-topbar-divider" aria-hidden="true" />
        <div className="auth-theme-switch" role="group" aria-label="Color theme">
          <button
            type="button"
            className="auth-theme-option"
            data-active={themeMode === "light"}
            aria-pressed={themeMode === "light"}
            onClick={() => selectTheme("light")}
          >
            <Sun size={15} aria-hidden="true" />
            <span>Light</span>
          </button>
          <button
            type="button"
            className="auth-theme-option"
            data-active={themeMode === "dark"}
            aria-pressed={themeMode === "dark"}
            onClick={() => selectTheme("dark")}
          >
            <Moon size={15} aria-hidden="true" />
            <span>Dark</span>
          </button>
        </div>
      </header>
      <div className="auth-card">
        <aside className="auth-header" aria-label="CSDRepoAI introduction">
          <div className="auth-brand-lockup">
            <div className="auth-logo-badge">
              <img src="/csd-ndmu-logo.png" alt="Notre Dame of Marbel University Computer Studies Department logo" className="auth-logo-image" />
            </div>
            <div className="auth-brand-copy">
              <h1 className="auth-logo-wordmark">CSDRepoAI</h1>
              <p className="auth-logo-subtitle">Notre Dame of Marbel University</p>
            </div>
          </div>

          <div className="auth-welcome-copy">
            <p className="auth-eyebrow">Research repository</p>
            <h2>Welcome to your <span>research hub.</span></h2>
            <p>Discover, preserve, and share the work shaping our community.</p>
          </div>

          <div className="auth-header-footer">
            <span>© 2026 CSDRepoAI. All rights reserved.</span>
          </div>
        </aside>

        <main className="auth-body">
          <div className="auth-form-wrap">
            {!isOnline && (
              <p className="auth-error auth-connection-error" role="alert">
                No internet connection. Please connect to the internet and try again.
              </p>
            )}
            <p className="auth-form-eyebrow">CSDRepoAI account access</p>
            <form onSubmit={handleSubmit} className="auth-form">
              <h2 className={!resetComplete && !recoveryActive && !showResetPrompt ? "auth-welcome-title" : undefined}>
                {resetComplete ? "Password reset complete" : recoveryActive ? "Set a new password" : showResetPrompt ? "Reset your password" : "Welcome back"}
              </h2>
              <p className="auth-form-sub">
                {resetComplete
                  ? "Your password has been reset successfully. You can now sign in with your new password."
                  : recoveryActive
                  ? "Use the password reset link to choose a new password for your account."
                  : showResetPrompt
                    ? "Enter your email and we will send you a password reset link."
                    : "Sign in with your institutional credentials to continue."}
              </p>

              {recoveryActive && (
                <>
                  <Field label="New password">
                    <div className="password-field">
                      <input
                        type={showPassword ? "text" : "password"}
                        placeholder="New password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        className="input password-input"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        className="password-toggle"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </Field>
                  <Field label="Confirm new password">
                    <div className="password-field">
                      <input
                        type={showPassword ? "text" : "password"}
                        placeholder="Confirm new password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        required
                        className="input password-input"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        className="password-toggle"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </Field>
                </>
              )}

              {!recoveryActive && !resetComplete && (
                <Field label="Email">
                  <input
                    type="email"
                    placeholder="you@ndmu.edu.ph"
                    value={form.email}
                    onChange={update("email")}
                    required
                    className="input"
                  />
                </Field>
              )}

              {!showResetPrompt && !recoveryActive && !resetComplete && (
                <Field label="Password">
                  <div className="password-field">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Password"
                      value={form.password}
                      onChange={update("password")}
                      required
                      className="input password-input"
                    />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="password-toggle"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                  </div>
                </Field>
              )}

              {error && <p className="auth-error">{error}</p>}
              {info && <p className="auth-info">{info}</p>}

              {resetComplete ? (
                <button
                  type="button"
                  className="btn btn-primary btn-block auth-submit"
                  onClick={() => {
                    setResetComplete(false);
                    setShowResetPrompt(false);
                    setError("");
                    setInfo("");
                    setForm((current) => ({ ...current, password: "" }));
                  }}
                >
                  Back to Login
                </button>
              ) : !recoveryActive && (
                <div className="auth-button-stack">
                  <button type="submit" disabled={loading || lockoutRemaining > 0} className="btn btn-primary btn-block auth-submit">
                    {loading ? "Please wait..." : lockoutRemaining > 0 ? `Try again in ${formatLockoutTime(lockoutRemaining)}` : showResetPrompt ? "Send Reset Link" : "Log In"}
                  </button>
                  <div className="auth-links">
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetPrompt((value) => !value);
                        setError("");
                        setInfo("");
                      }}
                      className="auth-switch"
                    >
                      {showResetPrompt ? "Back to sign in" : "Forgot password?"}
                    </button>
                  </div>
                  {!showResetPrompt && (
                    <>
                      <div className="auth-divider"><span>or</span></div>
                      <button
                        type="button"
                        className="google-signin-button"
                        onClick={handleGoogleSignIn}
                        disabled={loading}
                      >
                        <svg className="google-signin-mark" aria-hidden="true" viewBox="0 0 48 48">
                          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.6 5.9c4.44-4.1 7.16-10.14 7.16-17.55Z" />
                          <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" />
                          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.9l-7.6-5.9c-2.12 1.43-4.84 2.27-8.3 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
                        </svg>
                        {loading ? "Connecting to Google..." : "Continue with Google"}
                      </button>
                    </>
                  )}
                </div>
              )}

              {recoveryActive && (
                <button type="submit" disabled={loading} className="btn btn-primary btn-block auth-submit">
                  {loading ? "Please wait..." : "Reset Password"}
                </button>
              )}
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
