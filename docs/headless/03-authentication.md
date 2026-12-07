# Authentication

Spwig uses token-based authentication. After login, include `Authorization: Token <value>` in every request.

## Registration

```typescript
import { SpwigClient, SpwigValidationError } from '@spwig/sdk';

const spwig = new SpwigClient({ baseUrl: 'https://example.com' });

try {
  const { user, token } = await spwig.auth.register({
    username: 'johndoe',
    email: 'john@example.com',
    first_name: 'John',
    last_name: 'Doe',
    password: 'SecurePass123!',
    password_confirm: 'SecurePass123!',
  });
  spwig.setToken(token);
  // User is now logged in
} catch (err) {
  if (err instanceof SpwigValidationError) {
    console.log(err.fieldErrors);
    // { username: ["This username is already taken."], email: ["..."] }
  }
}
```

**API:** `POST /api/accounts/register/`
**Response:** `{ success: true, data: { user: {...}, token: "abc123" } }`

## Login

```typescript
const { user, token } = await spwig.auth.login({
  username: 'johndoe',
  password: 'SecurePass123!',
});
spwig.setToken(token);
```

**API:** `POST /api/accounts/login/`

### Accounts with two-factor authentication

If the account has 2FA turned on, the password alone does not log in. `login()`
throws `SpwigMfaRequiredError`; ask for a code and finish with
`completeMfaLogin()`:

```typescript
import { SpwigMfaRequiredError } from '@spwig/sdk';

try {
  const { token } = await spwig.auth.login({ username, password });
  spwig.setToken(token);
} catch (err) {
  if (!(err instanceof SpwigMfaRequiredError)) throw err;

  // err.methods: ['totp', 'recovery_codes'] - which kinds of code to offer
  const code = await askForCode(err.methods);
  const { token } = await spwig.auth.completeMfaLogin({ mfa_token: err.mfaToken, code });
  spwig.setToken(token);
}
```

The token lasts `err.expiresIn` seconds (5 minutes) and finishes one login. A
wrong code (`400`, `code: "invalid_code"`) can be retried with the same token.
After an expired or used token (`400`, `code: "mfa_token_invalid"`), start again
with `login()`. Code attempts are limited per account (`429`).

**API:** `POST /api/accounts/login/` returns `403` with `code: "mfa_required"`,
then `POST /api/accounts/login/2fa/`

## Logout

```typescript
await spwig.auth.logout();
spwig.setToken(undefined);
```

Invalidates the token server-side and clears it from the SDK.

## Password Reset

```typescript
// Step 1: Request reset email (always succeeds to prevent email enumeration).
// The link opens {Headless storefront URL}/reset-password/{uidb64}/{token}/, so set
// that URL in the store admin (Site Settings > General). If it is empty, the link
// opens the store's own reset page instead of yours.
await spwig.auth.requestPasswordReset({ email: 'john@example.com' });

// Step 2: User clicks link, your page extracts uidb64 + token from URL
await spwig.auth.confirmPasswordReset(uidb64, resetToken, {
  new_password: 'NewSecure456!',
  new_password_confirm: 'NewSecure456!',
});
```

## Social OAuth Providers

```typescript
// List configured providers
const providers = await spwig.auth.getSocialProviders();
// [{ provider: "google", name: "Google", is_configured: true }]

// Redirect user to OAuth flow (browser navigation)
window.location.href = `${baseUrl}/accounts/google/login/?process=login&next=/callback`;
```

After OAuth callback, the user has a session. Extract the token from the callback or use session auth.

## SMS Verification

For stores that require phone verification (TCPA double opt-in):

```typescript
// 1. Send verification code
await spwig.auth.sendSmsVerification({ phone_number: '+1234567890' });

// 2. User enters the code they received
await spwig.auth.verifySmsCode({
  phone_number: '+1234567890',
  code: '123456',
});

// 3. Resend if needed
await spwig.auth.resendSmsVerification({ phone_number: '+1234567890' });
```

**API endpoints:**
- `POST /api/accounts/sms/send-verification/`
- `POST /api/accounts/sms/verify/`
- `POST /api/accounts/sms/resend/`

## Guest Conversion

After a guest checkout, convert the session into a registered account:

```typescript
const { user, token } = await spwig.auth.convertGuest({
  password: 'SecurePass123!',
});
spwig.setToken(token);
// The guest's order history and cart are preserved
```

**API:** `POST /api/accounts/convert-guest/`

## Account Creation Context

Before showing the registration form, fetch the store's registration requirements:

```typescript
const ctx = await spwig.auth.getCreationContext();
// {
//   requires_email_verification: true,
//   password_min_length: 8,
//   social_providers: [{ provider: "google", name: "Google", is_configured: true }]
// }
```

Use this to display dynamic password rules and available social login buttons.

**API:** `GET /api/accounts/creation-context/`

## Token Storage

### Browser SPA
```typescript
// After login — persist token
localStorage.setItem('spwig_token', token);

// On app load — restore token
const saved = localStorage.getItem('spwig_token');
if (saved) spwig.setToken(saved);

// After logout — clear
localStorage.removeItem('spwig_token');
```

### Server-Side Rendering (Next.js / Nuxt)
```typescript
// Store token in httpOnly cookie via your API route
import { cookies } from 'next/headers';

export async function getServerSpwig() {
  const cookieStore = await cookies();
  const token = cookieStore.get('spwig_token')?.value;
  return new SpwigClient({
    baseUrl: process.env.SPWIG_BACKEND_URL!,
    token,
  });
}
```

## Handling 401 Unauthorized

```typescript
const spwig = new SpwigClient({
  baseUrl: 'https://example.com',
  onUnauthorized: () => {
    localStorage.removeItem('spwig_token');
    window.location.href = '/login';
  },
});
```

The `onUnauthorized` callback fires on any 401 response, before the error is thrown.
