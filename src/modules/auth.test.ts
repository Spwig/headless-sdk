import { describe, it, expect } from 'vitest';
import { AuthModule } from './auth.js';
import { SpwigApiError, SpwigMfaRequiredError } from '../errors.js';
import { createMockHttp } from '../test-utils/mock-http.js';

const credentials = { username: 'jo', password: 'pw' };

function failingWith(error: unknown) {
  return createMockHttp(() => {
    throw error;
  });
}

describe('AuthModule login with two-factor authentication', () => {
  it('returns the user and token for an account without 2FA', async () => {
    const result = { user: { id: 1 }, token: 't' };
    const mock = createMockHttp(result);
    await expect(new AuthModule(mock.http).login(credentials)).resolves.toEqual(result);
    expect(mock.only()).toMatchObject({ path: '/api/accounts/login/', body: credentials });
  });

  it('throws SpwigMfaRequiredError carrying what the code step needs', async () => {
    const mock = failingWith(
      new SpwigApiError(403, {
        success: false,
        code: 'mfa_required',
        message: 'Enter the code',
        mfa_token: 'challenge',
        methods: ['totp', 'recovery_codes'],
        expires_in: 300,
      }),
    );
    const err = await new AuthModule(mock.http).login(credentials).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SpwigMfaRequiredError);
    expect(err).toMatchObject({
      status: 403,
      message: 'Enter the code',
      mfaToken: 'challenge',
      methods: ['totp', 'recovery_codes'],
      expiresIn: 300,
    });
  });

  it('passes other 403 errors through unchanged', async () => {
    const other = new SpwigApiError(403, { success: false, message: 'Forbidden' });
    const err = await new AuthModule(failingWith(other).http).login(credentials).catch((e: unknown) => e);
    expect(err).toBe(other);
  });

  it('completes the sign-in with the token and a code', async () => {
    const mock = createMockHttp({ user: { id: 1 }, token: 't' });
    const input = { mfa_token: 'challenge', code: '123456' };
    await new AuthModule(mock.http).completeMfaLogin(input);
    expect(mock.only()).toMatchObject({
      method: 'post',
      path: '/api/accounts/login/2fa/',
      body: input,
    });
  });
});
