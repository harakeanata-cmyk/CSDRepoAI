import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAuthenticatedSession,
  isTransientAuthError,
  isUnregisteredGoogleIdentity,
  refreshAuthSessionIfNeeded,
  shouldRefreshAuthSession,
} from './authSession.js';

test('applyAuthenticatedSession stores the authenticated user and role', () => {
  let sessionState = null;
  let profileState = null;

  const session = { access_token: 'abc123' };
  const user = {
    id: 'user-1',
    email: 'admin@csdrepoai.com',
    user_metadata: {
      full_name: 'Admin User',
      role: 'admin',
    },
  };

  const result = applyAuthenticatedSession({
    session,
    user,
    setSession: (value) => {
      sessionState = value;
    },
    setProfile: (value) => {
      profileState = value;
    },
  });

  assert.equal(sessionState, session);
  assert.equal(profileState.email, 'admin@csdrepoai.com');
  assert.equal(profileState.role, 'admin');
  assert.equal(result.profile.role, 'admin');
});

test('refreshes a session that expires within the refresh buffer', async () => {
  const now = 1_000_000;
  const session = { expires_at: (now + 30_000) / 1000, refresh_token: 'refresh-token' };
  const refreshedSession = { access_token: 'fresh-token', expires_at: (now + 3_600_000) / 1000 };
  let refreshOptions;

  const result = await refreshAuthSessionIfNeeded({
    refreshSession: async (options) => {
      refreshOptions = options;
      return { data: { session: refreshedSession }, error: null };
    },
  }, session, now);

  assert.deepEqual(refreshOptions, { refresh_token: 'refresh-token' });
  assert.equal(result.session, refreshedSession);
  assert.equal(result.refreshed, true);
});

test('does not refresh a session that is still valid beyond the refresh buffer', async () => {
  const session = { expires_at: 4_000, refresh_token: 'refresh-token' };
  let refreshCalled = false;
  const result = await refreshAuthSessionIfNeeded({
    refreshSession: async () => {
      refreshCalled = true;
      return { data: { session }, error: null };
    },
  }, session, 1_000_000);

  assert.equal(refreshCalled, false);
  assert.equal(result.session, session);
  assert.equal(result.refreshed, false);
  assert.equal(shouldRefreshAuthSession(session, 1_000_000), false);
});

test('recognizes transient network and server errors without classifying auth errors as transient', () => {
  assert.equal(isTransientAuthError(new TypeError('Failed to fetch')), true);
  assert.equal(isTransientAuthError({ status: 503, message: 'Service unavailable' }), true);
  assert.equal(isTransientAuthError({ status: 401, message: 'Invalid token' }), false);
});

test('allows Google identities only when their authenticated user has a registered profile', () => {
  const googleOnlyUser = { app_metadata: { provider: 'google', providers: ['google'] } };
  const linkedGoogleUser = { app_metadata: { provider: 'email', providers: ['email', 'google'] } };
  const emailUser = { app_metadata: { provider: 'email', providers: ['email'] } };

  assert.equal(isUnregisteredGoogleIdentity(googleOnlyUser, false), true);
  assert.equal(isUnregisteredGoogleIdentity(googleOnlyUser, null), true);
  assert.equal(isUnregisteredGoogleIdentity(googleOnlyUser, true), false);
  assert.equal(isUnregisteredGoogleIdentity(linkedGoogleUser, true), false);
  assert.equal(isUnregisteredGoogleIdentity(emailUser, false), false);
});
