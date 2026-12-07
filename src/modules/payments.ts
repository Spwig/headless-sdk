import type { HttpClient } from '../utils/fetch.js';
import type { RequestOptions } from '../utils/types.js';

/** Something the customer still has to do, such as 3D Secure. */
export interface PaymentAction {
  type: string;
  url: string | null;
  data: Record<string, unknown>;
}

export interface PaymentIntent {
  /** The store's ID of this payment. Pass it to `getIntent()`, not the provider's ID. */
  intent_id: string;
  /**
   * `created`, `requires_payment_method`, `requires_confirmation`, `requires_action`,
   * `processing`, `succeeded`, `failed` or `canceled`.
   */
  status: string;
  /** The order this pays for. It exists, unpaid, from the moment the intent is created. */
  order_id: string;
  order_number: string;
  requires_action: boolean;
  action: PaymentAction | null;
  /** Why the payment failed or was declined. */
  error: { code: string; message: string } | null;

  // The rest is only returned while the payment is open.

  checkout_type?: 'hosted' | 'embedded';
  /** Page to send the customer to (hosted checkout). */
  checkout_url?: string | null;
  /** Secret for the provider's browser SDK (embedded checkout). */
  client_secret?: string | null;
  publishable_key?: string;
  handler_config?: Record<string, unknown> | null;
  provider_key?: string | null;
  expires_at?: string;
  [key: string]: unknown;
}

export interface SavedPaymentMethod {
  id: string;
  type: string;
  provider: string;
  last_four: string | null;
  brand: string | null;
  exp_month: number | null;
  exp_year: number | null;
  is_default: boolean;
  [key: string]: unknown;
}

export interface CreatePaymentIntentInput {
  /**
   * URL the provider redirects the customer to after a successful
   * payment (e.g. after a 3DS challenge). Required by the backend's
   * orchestration endpoint; passed through to Stripe / Adyen / etc.
   */
  return_url: string;
  /**
   * URL the provider redirects the customer to if they cancel out of
   * the payment flow.
   */
  cancel_url: string;
  /**
   * Optional explicit checkout session. Defaults to the current user's
   * (or visitor's) active cart's session — typically you don't need to
   * pass this.
   *
   * ⚠️ Breaking change (Spwig 1.7.1): this is the CheckoutSession integer PK,
   * not a UUID string. Previously typed/documented as a UUID; the backend
   * treats it as an integer.
   */
  checkout_session_id?: number;
  /**
   * Optional explicit payment provider account UUID. Defaults to the
   * provider already selected on the checkout session.
   */
  provider_id?: string;
  /** Optional saved-card / saved-method UUID for returning customers. */
  saved_method_id?: string;
  /**
   * Optional metadata. The store uses `email`, `contact_name` and `language`; anything
   * else is kept on the order under `custom` and not sent to the payment provider.
   */
  metadata?: Record<string, unknown>;
}

/** Payment API: payment intents and saved payment methods. */
export class PaymentsModule {
  constructor(private http: HttpClient) {}

  /**
   * Create the order (unpaid) and a payment intent for it, from the current checkout.
   * Don't call `checkout.complete()` as well.
   */
  async createIntent(data: CreatePaymentIntentInput, opts?: RequestOptions): Promise<PaymentIntent> {
    return this.http.post('/api/payments/intents/', data, opts);
  }

  /**
   * Get a payment intent by its `intent_id`. This also makes the store check the payment
   * with the provider, so call it after the customer has paid in the browser.
   */
  async getIntent(id: string, opts?: RequestOptions): Promise<PaymentIntent> {
    return this.http.get(`/api/payments/intents/${id}/`, undefined, opts);
  }

  /**
   * Confirm a payment intent on the server. Not needed after the provider's browser SDK
   * has confirmed it; use `getIntent()` then.
   */
  async confirmIntent(id: string, data?: Record<string, unknown>, opts?: RequestOptions): Promise<PaymentIntent> {
    return this.http.post(`/api/payments/intents/${id}/confirm/`, data, opts);
  }

  /** Cancel a payment intent. */
  async cancelIntent(id: string, opts?: RequestOptions): Promise<PaymentIntent> {
    return this.http.post(`/api/payments/intents/${id}/cancel/`, undefined, opts);
  }

  /** List saved payment methods. Requires authentication. */
  async listMethods(opts?: RequestOptions): Promise<SavedPaymentMethod[]> {
    return this.http.get('/api/payments/methods/', undefined, opts);
  }

  /** Save a new payment method. */
  async createMethod(data: Record<string, unknown>, opts?: RequestOptions): Promise<SavedPaymentMethod> {
    return this.http.post('/api/payments/methods/', data, opts);
  }

  /** Delete a saved payment method. */
  async deleteMethod(id: string, opts?: RequestOptions): Promise<void> {
    await this.http.delete(`/api/payments/methods/${id}/`, opts);
  }

  /** Set a payment method as the default. */
  async setDefaultMethod(id: string, opts?: RequestOptions): Promise<SavedPaymentMethod> {
    return this.http.post(`/api/payments/methods/${id}/set-default/`, undefined, opts);
  }
}
