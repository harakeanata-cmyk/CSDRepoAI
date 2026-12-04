import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecoveryCode, parseRecoveryParams } from './authRecovery.js';

test('detects Supabase recovery links from the URL hash', () => {
  const params = parseRecoveryParams('#access_token=abc&refresh_token=xyz&expires_at=123&type=recovery');

  assert.equal(params.isRecovery, true);
  assert.equal(params.type, 'recovery');
  assert.equal(params.accessToken, 'abc');
  assert.equal(params.refreshToken, 'xyz');
  assert.equal(params.expiresAt, '123');
});

test('ignores non-recovery URL fragments', () => {
  const params = parseRecoveryParams('#error=access_denied');

  assert.equal(params.isRecovery, false);
  assert.equal(params.type, null);
  assert.equal(params.accessToken, null);
});

test('detects code-based recovery links', () => {
  assert.deepEqual(parseRecoveryCode('?code=recovery-code'), { code: 'recovery-code', isRecovery: true });
});

test('does not treat a Google OAuth callback code as a recovery code', () => {
  assert.deepEqual(parseRecoveryCode('?code=oauth-code&oauth_callback=google'), { code: null, isRecovery: false });
});
