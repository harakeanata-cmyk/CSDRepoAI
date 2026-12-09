import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { normalizeEmail, validatePassword } from "../lib/authValidation";
import { validatePersonNameFields } from "../lib/nameValidation";
import { parseRecoveryCode, parseRecoveryParams } from "../lib/authRecovery";
import { getPasswordResetRedirectTo } from "../lib/authReset";
import { buildProfileState } from "../lib/authProfile";
import { applyAuthenticatedSession, isTransientAuthError, refreshAuthSessionIfNeeded } from "../lib/authSession";
import { clearSubmissionDraft } from "../lib/submissionDraftStore";
import { clearOcrDraft } from "../lib/ocrDraftStore";

const AuthContext = createContext(null);

function formatAuthError(error) {
  if (!error) return null;

  const message = error.message?.toLowerCase() ?? "";

  if (message.includes("rate limit")) {
    return "Too many signup emails were sent recently. Please wait a few minutes, use a different email address, and try again.";
  }

  if (message.includes("invalid login credentials")) {
    return "The email or password is incorrect.";
  }

  if (message.includes("failed to fetch") || message.includes("networkerror") || message.includes("network error")) {
    return "No internet connection. Please connect to the internet and try again.";
  }

  if (message.includes("email")) {
    return "Please enter a valid email address.";
  }

  return error.message;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [hasRegisteredProfile, setHasRegisteredProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recoverySession, setRecoverySession] = useState(false);
  const verifiedSession = useRef({ accessToken: null, expiresAt: 0 });
  const sessionRef = useRef(null);
  // Why the last verifySession() call ended the session (e.g. the admin
  // deactivated the account), so guarded pages can explain it on /login.
  const sessionEndReason = useRef(null);
  const getSessionEndReason = useCallback(() => sessionEndReason.current, []);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  async function loadProfile(userId, user = null) {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();
    if (error) {
      console.error("Failed to load profile:", error.message);
      setHasRegisteredProfile(error.code === "PGRST116" ? false : null);
      const fallbackProfile = buildProfileState(user);
      setProfile(fallbackProfile);
      return { profile: fallbackProfile, error };
    } else {
      const nextProfile = buildProfileState(user, data);
      setHasRegisteredProfile(true);
      setProfile(nextProfile);
      return { profile: nextProfile, error: null };
    }
  }

  async function clearInactiveSession() {
    verifiedSession.current = { accessToken: null, expiresAt: 0 };
    sessionRef.current = null;
    setSession(null);
    setProfile(null);
    setHasRegisteredProfile(null);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  }

  const verifySession = useCallback(async ({ force = false } = {}) => {
    let currentSession = null;
    sessionEndReason.current = null;
    const preserveSession = () => {
      const sessionToKeep = currentSession?.user?.id ? currentSession : sessionRef.current;
      if (!sessionToKeep?.user?.id) return false;
      setSession(sessionToKeep);
      return true;
    };

    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      currentSession = data?.session || null;
      if (sessionError) {
        if (isTransientAuthError(sessionError)) return preserveSession();
        verifiedSession.current = { accessToken: null, expiresAt: 0 };
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        setSession(null);
        setProfile(null);
        setHasRegisteredProfile(null);
        return false;
      }
      if (!currentSession?.user?.id || !currentSession.access_token) {
        verifiedSession.current = { accessToken: null, expiresAt: 0 };
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        setSession(null);
        setProfile(null);
        setHasRegisteredProfile(null);
        return false;
      }

      const refreshed = await refreshAuthSessionIfNeeded(supabase.auth, currentSession);
      if (refreshed.error) {
        if (isTransientAuthError(refreshed.error)) return preserveSession();
        await clearInactiveSession();
        return false;
      }
      if (refreshed.refreshed) {
        currentSession = refreshed.session;
        if (!currentSession?.user?.id || !currentSession.access_token) {
          await clearInactiveSession();
          return false;
        }
      }

      const { accessToken, expiresAt } = verifiedSession.current;
      const sessionExpiresAt = Number(currentSession.expires_at || 0) * 1000;
      if (!force && accessToken === currentSession.access_token && expiresAt > Date.now() && (!sessionExpiresAt || sessionExpiresAt > Date.now())) {
        return true;
      }

      // getSession reads the local token; getUser asks Supabase Auth to verify it.
      const { data: { user: verifiedUser }, error: userError } = await supabase.auth.getUser(currentSession.access_token);
      if (userError && isTransientAuthError(userError)) return preserveSession();
      if (userError || !verifiedUser?.id || verifiedUser.id !== currentSession.user.id) {
        verifiedSession.current = { accessToken: null, expiresAt: 0 };
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        setSession(null);
        setProfile(null);
        setHasRegisteredProfile(null);
        return false;
      }

      // Check the database on each guarded navigation and at least once a
      // minute, so deactivation invalidates a previously issued session too.
      const { data: accountProfile, error: profileError } = await supabase
        .from("profiles")
        .select("is_active")
        .eq("id", verifiedUser.id)
        .maybeSingle();
      if (profileError && isTransientAuthError(profileError)) return preserveSession();
      if (profileError || !accountProfile || accountProfile.is_active === false) {
        if (accountProfile?.is_active === false) sessionEndReason.current = "account-deactivated";
        await clearInactiveSession();
        return false;
      }

      verifiedSession.current = {
        accessToken: currentSession.access_token,
        expiresAt: Math.min(sessionExpiresAt || Infinity, Date.now() + 60_000),
      };
      return true;
    } catch (error) {
      if (isTransientAuthError(error)) return preserveSession();
      verifiedSession.current = { accessToken: null, expiresAt: 0 };
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      setSession(null);
      setProfile(null);
      setHasRegisteredProfile(null);
      return false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;

      setSession(session);
      if (session?.user) await loadProfile(session.user.id, session.user);
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecoverySession(true);
      if (!session || session.access_token !== verifiedSession.current.accessToken) {
        verifiedSession.current = { accessToken: null, expiresAt: 0 };
      }
      setSession(session);
      if (session?.user) {
        loadProfile(session.user.id, session.user);
      } else {
        setProfile(null);
        setHasRegisteredProfile(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signIn(email, password) {
    const normalizedEmail = normalizeEmail(email);
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });

    if (error) {
      if (error.message?.toLowerCase().includes("invalid login credentials")) {
        // A failed attempt must not leave a stale prior session active in the
        // current tab, which could keep protected pages issuing unauthorized
        // API requests after the user returns to the login screen.
        await clearInactiveSession();
      } else {
        console.warn("Supabase signIn error:", error);
      }
    }

    if (!error && data?.session?.user) {
      applyAuthenticatedSession({
        session: data.session,
        user: data.session.user,
        setSession,
        setProfile,
      });
      const { profile, error: profileError } = await loadProfile(data.session.user.id, data.session.user);
      if (profileError || !profile || profile.is_active === false) {
        await clearInactiveSession();
        const inactiveError = new Error(profile?.is_active === false
          ? "This account has been deactivated. Please contact an administrator to reactivate it."
          : "Unable to verify this account. Please try again shortly.");
        return { error: inactiveError, friendlyError: inactiveError.message };
      }
      return { error: null, friendlyError: null };
    }

    return { error, friendlyError: formatAuthError(error) };
  }

  async function signInWithGoogle() {
    const redirectTo = new URL(getPasswordResetRedirectTo(window.location.origin));
    redirectTo.searchParams.set("oauth_callback", "google");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirectTo.toString(),
        queryParams: { prompt: "select_account" },
      },
    });

    if (error) console.warn("Supabase Google sign-in error:", error);
    return { error, friendlyError: formatAuthError(error) };
  }

  async function updatePassword(password) {
    const { error } = await supabase.auth.updateUser({ password });
    return { error, friendlyError: formatAuthError(error) };
  }

  async function resetPassword(email) {
    try {
      const redirectTo = getPasswordResetRedirectTo(typeof window !== "undefined" ? window.location.origin : "");
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });

      return { error, friendlyError: formatAuthError(error) };
    } catch (error) {
      return { error, friendlyError: formatAuthError(error) };
    }
  }

  async function handleRecoveryLink() {
    if (typeof window === "undefined") return { handled: false, error: null };

    const { isRecovery, accessToken, refreshToken, type } = parseRecoveryParams(window.location.hash);
    const { isRecovery: hasCode, code } = parseRecoveryCode(window.location.search);
    if (!isRecovery && !hasCode) {
      return recoverySession ? { handled: true, error: null, type: "recovery" } : { handled: false, error: null };
    }

    try {
      const { data, error } = hasCode
        ? await supabase.auth.exchangeCodeForSession(code)
        : await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken || "",
          });

      if (error) {
        return { handled: true, error, friendlyError: formatAuthError(error) };
      }

      if (data?.session) {
        setRecoverySession(true);
        setSession(data.session);
        if (data.session.user) {
          await loadProfile(data.session.user.id, data.session.user);
        }
      }

      return { handled: true, error: null, friendlyError: null, type: type || "recovery" };
    } catch (recoveryError) {
      return { handled: true, error: recoveryError, friendlyError: formatAuthError(recoveryError) };
    }
  }

  async function sendLoginCode(email) {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    return { error, friendlyError: formatAuthError(error) };
  }

  async function verifyLoginCode(email, token) {
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });

    return { data, error, friendlyError: formatAuthError(error) };
  }

  async function signUp({ email, password, fullName, firstName, middleName, lastName, suffix, role, studentNumber, program }) {
    const normalizedEmail = normalizeEmail(email);
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) {
      return { error: { message: passwordCheck.message }, friendlyError: passwordCheck.message, localFallback: false };
    }

    const normalizedRole = role === "faculty" ? "faculty" : "student";
    const resolvedFirstName = firstName ?? (fullName ? fullName.trim().split(/\s+/)[0] || "" : "");
    const resolvedMiddleName = middleName ?? "";
    const resolvedLastName = lastName ?? (fullName ? fullName.trim().split(/\s+/).slice(1).join(" ") || "" : "");
    const resolvedSuffix = suffix ?? "";
    const nameCheck = validatePersonNameFields({ first_name: resolvedFirstName, middle_name: resolvedMiddleName, last_name: resolvedLastName, suffix: resolvedSuffix });
    if (!nameCheck.ok) {
      const message = Object.values(nameCheck.errors)[0];
      return { error: { message }, friendlyError: message, localFallback: false };
    }
    const { first_name: cleanFirstName, middle_name: cleanMiddleName, last_name: cleanLastName, suffix: cleanSuffix } = nameCheck.normalized;
    const resolvedFullName = [cleanFirstName, cleanMiddleName, cleanLastName, cleanSuffix].filter(Boolean).join(" ");

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: resolvedFullName,
            first_name: cleanFirstName,
            middle_name: cleanMiddleName,
            last_name: cleanLastName,
            suffix: cleanSuffix,
            role: normalizedRole,
          },
        },
      });

      if (error) {
        console.warn("Supabase signup failed:", error.message);
        return { error, friendlyError: formatAuthError(error), localFallback: false, requiresConfirmation: false };
      }

      if (data?.user) {
        const { error: profileError } = await supabase
          .from("profiles")
          .upsert({
            id: data.user.id,
            email,
            full_name: resolvedFullName,
            first_name: cleanFirstName,
            middle_name: cleanMiddleName,
            last_name: cleanLastName,
            suffix: cleanSuffix,
            role: normalizedRole,
            student_number: normalizedRole === "student" ? studentNumber : null,
            faculty_number: normalizedRole === "faculty" ? studentNumber : null,
            program,
          });

        if (profileError) {
          console.error("Profile upsert failed:", profileError.message);
        }
      }

      if (data?.user && data?.session) {
        applyAuthenticatedSession({
          session: data.session,
          user: data.user,
          setSession,
          setProfile,
        });
        await loadProfile(data.user.id, data.user);
        return { error: null, friendlyError: null, localFallback: false, requiresConfirmation: false };
      }

      return { error: null, friendlyError: null, localFallback: false, requiresConfirmation: true };
    } catch (signupError) {
      console.warn("Supabase signup failed:", signupError);
      return { error: signupError, friendlyError: formatAuthError(signupError), localFallback: false, requiresConfirmation: false };
    }
  }

  async function signOut() {
    const userId = session?.user?.id;
    setSession(null);
    setProfile(null);
    setRecoverySession(false);
    // Drafts include uploaded file bytes in IndexedDB. Clear both submission
    // and OCR work at logout so private uploads and extracted text do not
    // reappear when the account signs in again.
    if (userId) {
      await Promise.allSettled([clearSubmissionDraft(userId), clearOcrDraft(userId)]);
    }
    try {
      const { error } = await supabase.auth.signOut();
      if (!error) return { error: null };

      // Preserve logout locally when the remote revocation request cannot finish.
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      return { error };
    } catch (error) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      return { error };
    }
  }

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    hasRegisteredProfile,
    role: profile?.role ?? null,
    loading,
    verifySession,
    getSessionEndReason,
    recoverySession,
    signIn,
    signInWithGoogle,
    sendLoginCode,
    verifyLoginCode,
    signUp,
    signOut,
    updatePassword,
    resetPassword,
    handleRecoveryLink,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
