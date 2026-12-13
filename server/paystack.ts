/**
 * Paystack (https://paystack.com/docs/api). Online payment is only switched on when
 * PAYSTACK_SECRET_KEY is set. We never trust the browser: a payment counts only after our
 * server asks Paystack directly (verify) or Paystack calls us with a signed webhook.
 */
import crypto from 'node:crypto';

const BASE = 'https://api.paystack.co';

export function paystackConfigured() {
  return !!process.env.PAYSTACK_SECRET_KEY;
}

export function paystackMode(): 'test' | 'live' | null {
  const k = process.env.PAYSTACK_SECRET_KEY;
  if (!k) return null;
  return k.startsWith('sk_live_') ? 'live' : 'test';
}

export class PaystackError extends Error {}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new PaystackError('Online payment is not set up yet.');
  const res = await fetch(BASE + path, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
  if (!res.ok || !json.status) throw new PaystackError(json.message || `Paystack error (${res.status})`);
  return json.data as T;
}

export function initializeTransaction(input: { email: string; amountKobo: number; reference: string; callbackUrl: string; metadata: Record<string, unknown> }) {
  return call<{ authorization_url: string; access_code: string; reference: string }>('/transaction/initialize', {
    method: 'POST',
    body: { email: input.email, amount: input.amountKobo, currency: 'NGN', reference: input.reference, callback_url: input.callbackUrl, metadata: input.metadata },
  });
}

export interface VerifiedTransaction {
  id: number;
  status: string; // "success" | "failed" | "abandoned" | ...
  amount: number; // kobo
  currency: string;
  reference: string;
  channel?: string;
  paid_at?: string | null;
}

export function verifyTransaction(reference: string) {
  return call<VerifiedTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export function refundTransaction(reference: string, amountKobo: number) {
  return call<{ id: number; status: string }>('/refund', { method: 'POST', body: { transaction: reference, amount: amountKobo } });
}

/** Paystack signs each webhook with HMAC-SHA512 of the raw body, using our secret key. */
export function validWebhookSignature(rawBody: Buffer, signature: string | undefined, secret = process.env.PAYSTACK_SECRET_KEY): boolean {
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
