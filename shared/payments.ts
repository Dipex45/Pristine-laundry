import type { Service } from './catalog';
import type { Kobo } from './money';
import { estimate, PricingError, type Estimate, type Fulfilment, type PricingConfig } from './pricing';

export interface QuoteLineInput {
  serviceId: string;
  /** The real weight (kg) or count after inspection. */
  quantity: number;
  /** Staff can set a price for this order only (e.g. a service with no list price yet). */
  unitPriceKobo?: number | null;
}

/**
 * The final price after we weigh and count. Uses the same maths as the booking estimate,
 * so the customer sees the same breakdown. Every line must have a price.
 */
export function finalQuote(
  lines: QuoteLineInput[],
  order: { fulfilment: Fulfilment; express: boolean },
  services: Service[],
  config: PricingConfig,
): Estimate {
  const priced = services.map((s) => {
    const line = lines.find((l) => l.serviceId === s.id);
    return line && line.unitPriceKobo !== undefined && line.unitPriceKobo !== null ? { ...s, unitPriceKobo: line.unitPriceKobo, active: true } : { ...s, active: true };
  });
  const q = estimate({ lines: lines.map((l) => ({ serviceId: l.serviceId, quantity: l.quantity })), fulfilment: order.fulfilment, express: order.express }, priced, config);
  const missing = q.lines.filter((l) => l.totalKobo === null).map((l) => l.name);
  if (missing.length) throw new PricingError(`Please enter a price for ${missing.join(', ')}`);
  if (!q.complete) throw new PricingError(`Please set these first: ${q.pending.join(', ')}`);
  return q;
}

/** The customer must agree when the final price differs from what they saw, or they saw no full price. */
export function needsCustomerApproval(bookedEstimate: Estimate, final: Estimate): boolean {
  return !bookedEstimate.complete || bookedEstimate.totalKobo !== final.totalKobo;
}

export interface PaymentLike {
  status: 'pending' | 'succeeded' | 'failed';
  amountKobo: Kobo;
}
export interface RefundLike {
  status: 'requested' | 'approved' | 'rejected' | 'paid';
  amountKobo: Kobo;
}

/** Money we have received (confirmed payments). Refunds are counted separately. */
export function amountPaid(payments: PaymentLike[]): Kobo {
  return payments.filter((p) => p.status === 'succeeded').reduce((a, p) => a + p.amountKobo, 0);
}

/** Money we have given back. A refund never makes the customer owe that money again. */
export function amountRefunded(refunds: RefundLike[]): Kobo {
  return refunds.filter((r) => r.status === 'paid').reduce((a, r) => a + r.amountKobo, 0);
}

export function paymentStatusFor(dueKobo: Kobo | null, payments: PaymentLike[], refunds: RefundLike[] = []): 'unpaid' | 'partially_paid' | 'paid' | 'refunded' {
  const gotIn = amountPaid(payments);
  if (gotIn > 0 && amountRefunded(refunds) >= gotIn) return 'refunded';
  if (gotIn <= 0) return 'unpaid';
  if (dueKobo !== null && gotIn >= dueKobo) return 'paid';
  return 'partially_paid';
}

export function balanceDue(dueKobo: Kobo | null, payments: PaymentLike[]): Kobo | null {
  if (dueKobo === null) return null;
  return Math.max(0, dueKobo - amountPaid(payments));
}

/** Most we can still refund on a payment. */
export function refundable(payment: PaymentLike, refunds: RefundLike[]): Kobo {
  if (payment.status !== 'succeeded') return 0;
  const taken = refunds.filter((r) => r.status !== 'rejected').reduce((a, r) => a + r.amountKobo, 0);
  return Math.max(0, payment.amountKobo - taken);
}

export const METHOD_LABEL = { paystack: 'Online (Paystack)', bank_transfer: 'Bank transfer', cash: 'Cash' } as const;
