import { buildProfileState } from './authProfile.js';

export const SESSION_REFRESH_BUFFER_MS = 60_000;

export function isUnregisteredGoogleIdentity(user, hasRegisteredProfile) {
  const appMetadata = user?.app_metadata ?? {};
  const providers = Array.isArray(appMetadata.providers) ? appMetadata.providers : [];
  const identities = Array.isArray(user?.identities) ? user.identities : [];
  const hasGoogleIdentity = appMetadata.provider === 'google'
    || providers.includes('google')
    || identities.some((identity) => identity?.provider === 'google');

  return hasGoogleIdentity && hasRegisteredProfile !== true;
}

export function applyAuthenticatedSession({ session, user, setSession, setProfile }) {
  const nextSession = session ?? null;
  const nextProfile = buildProfileState(user, {
    id: user?.id ?? null,
    email: user?.email ?? null,
    full_name: user?.user_metadata?.full_name ?? null,
    first_name: user?.user_metadata?.first_name ?? null,
    middle_name: user?.user_metadata?.middle_name ?? null,
    last_name: user?.user_metadata?.last_name ?? null,
    suffix: user?.user_metadata?.suffix ?? null,
    role: user?.user_metadata?.role ?? null,
    student_number: user?.user_metadata?.student_number ?? null,
    faculty_number: user?.user_metadata?.faculty_number ?? null,
    program: user?.user_metadata?.program ?? null,
  });

  setSession(nextSession);
  setProfile(nextProfile);

  return { session: nextSession, profile: nextProfile };
}

export function shouldRefreshAuthSession(session, now = Date.now()) {
  const expiresAt = Number(session?.expires_at || 0) * 1000;
  return Boolean(expiresAt && expiresAt <= now + SESSION_REFRESH_BUFFER_MS);
}

export async function refreshAuthSessionIfNeeded(auth, session, now = Date.now()) {
  if (!shouldRefreshAuthSession(session, now)) {
    return { session, error: null, refreshed: false };
  }

  const refreshOptions = session?.refresh_token ? { refresh_token: session.refresh_token } : undefined;
  const { data, error } = await auth.refreshSession(refreshOptions);
  return { session: data?.session || null, error, refreshed: true };
}

export function isTransientAuthError(error) {
  const status = Number(error?.status || error?.statusCode || 0);
  const name = String(error?.name || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();

  return (error instanceof TypeError && /fetch|network|load failed/.test(message))
    || name.includes("retryablefetch")
    || name === "aborterror"
    || status === 408
    || status === 429
    || status >= 500
    || /failed to fetch|network|timeout|offline|temporarily unavailable/.test(message);
}
