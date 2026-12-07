import { SpwigMfaRequiredError } from '../errors.js';
import type { HttpClient } from '../utils/fetch.js';
import type { RequestOptions } from '../utils/types.js';

export interface RegisterInput {
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  password: string;
  password_confirm: string;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface MfaLoginInput {
  /** `mfaToken` from the `SpwigMfaRequiredError` that `login()` threw. */
  mfa_token: string;
  /** Code from the authenticator app, or a recovery code. */
  code: string;
}

export interface PasswordResetInput {
  email: string;
}

export interface PasswordResetConfirmInput {
  new_password: string;
  new_password_confirm: string;
}

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export interface OAuthProvider {
  provider: string;
  name: string;
  is_configured: boolean;
}

export interface SmsVerificationInput {
  phone_number: string;
}

export interface SmsVerifyInput {
  phone_number: string;
  code: string;
}

export interface ConvertGuestInput {
  password: string;
}

export interface AccountCreationContext {
  requires_email_verification: boolean;
  password_min_length: number;
  social_providers: OAuthProvider[];
  [key: string]: unknown;
}

/** Authentication API: login, register, logout, password reset, SMS verification. */
export class AuthModule {
  constructor(private http: HttpClient) {}

  /**
   * Register a new customer account.
   * Returns the created user and an auth token.
   */
  async register(data: RegisterInput, opts?: RequestOptions): Promise<AuthResponse> {
    return this.http.post('/api/accounts/register/', data, opts);
  }

  /**
   * Log in with username and password.
   * Returns the user profile and an auth token.
   *
   * Throws `SpwigMfaRequiredError` if the account has two-factor
   * authentication; finish with `completeMfaLogin()`.
   */
  async login(data: LoginInput, opts?: RequestOptions): Promise<AuthResponse> {
    try {
      return await this.http.post<AuthResponse>('/api/accounts/login/', data, opts);
    } catch (err) {
      if (SpwigMfaRequiredError.matches(err)) throw new SpwigMfaRequiredError(err.body);
      throw err;
    }
  }

  /**
   * Finish logging in to an account with two-factor authentication.
   * A wrong code can be retried with the same token until it expires.
   */
  async completeMfaLogin(data: MfaLoginInput, opts?: RequestOptions): Promise<AuthResponse> {
    return this.http.post('/api/accounts/login/2fa/', data, opts);
  }

  /** Log out and invalidate the current auth token. */
  async logout(opts?: RequestOptions): Promise<void> {
    await this.http.post('/api/accounts/logout/', undefined, opts);
  }

  /**
   * Request a password reset email.
   * Always returns success to prevent email enumeration.
   */
  async requestPasswordReset(data: PasswordResetInput, opts?: RequestOptions): Promise<void> {
    await this.http.post('/api/accounts/password-reset/', data, opts);
  }

  /** Confirm a password reset using the token from the reset email. */
  async confirmPasswordReset(
    uidb64: string,
    token: string,
    data: PasswordResetConfirmInput,
    opts?: RequestOptions,
  ): Promise<void> {
    await this.http.post(`/api/accounts/password-reset-confirm/${uidb64}/${token}/`, data, opts);
  }

  /** List available social/OAuth login providers. */
  async getSocialProviders(opts?: RequestOptions): Promise<OAuthProvider[]> {
    return this.http.get('/api/accounts/social/providers/', undefined, opts);
  }

  // --- SMS Verification (TCPA double opt-in) ---

  /** Send an SMS verification code to the provided phone number. */
  async sendSmsVerification(data: SmsVerificationInput, opts?: RequestOptions): Promise<void> {
    await this.http.post('/api/accounts/sms/send-verification/', data, opts);
  }

  /** Verify an SMS code. */
  async verifySmsCode(data: SmsVerifyInput, opts?: RequestOptions): Promise<void> {
    await this.http.post('/api/accounts/sms/verify/', data, opts);
  }

  /** Resend the SMS verification code. */
  async resendSmsVerification(data: SmsVerificationInput, opts?: RequestOptions): Promise<void> {
    await this.http.post('/api/accounts/sms/resend/', data, opts);
  }

  // --- Guest conversion ---

  /** Convert a guest checkout session into a registered account. */
  async convertGuest(data: ConvertGuestInput, opts?: RequestOptions): Promise<AuthResponse> {
    return this.http.post('/api/accounts/convert-guest/', data, opts);
  }

  /** Get context for account creation (password requirements, available providers, etc.). */
  async getCreationContext(opts?: RequestOptions): Promise<AccountCreationContext> {
    return this.http.get('/api/accounts/creation-context/', undefined, opts);
  }
}
