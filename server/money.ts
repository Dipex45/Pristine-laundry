/**
 * Quotes, payments and refunds. Every function that changes money runs in one database
 * transaction, so an order's payment status and its steps always agree.
 */
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { balanceDue, finalQuote, needsCustomerApproval, paymentStatusFor, refundable, type QuoteLineInput } from '../shared/payments';
import { canTransition, type OrderStatus } from '../shared/orderStatus';
import type { Estimate } from '../shared/pricing';
import { PricingError } from '../shared/pricing';
import { prisma, getOrderInTx, moveOrder, listServices, getSettings, type Actor, ConflictError } from './repo';
import * as paystack from './paystack';
import { notify, notifyStaff } from './updates';

export class MoneyError extends Error {}

const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

export function newReference(prefix: 'PLP' | 'PLB' | 'PLC') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * After any payment or refund: work out paid / part paid / refunded, and move the order
 * forward when it is fully paid.
 */
async function settle(tx: Prisma.TransactionClient, orderId: string, actor: Actor) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: { include: { refunds: true } } } });
  const refunds = o.payments.flatMap((p) => p.refunds);
  const status = paymentStatusFor(o.quotedTotalKobo, o.payments, refunds);
  if (status !== o.paymentStatus) await tx.order.update({ where: { id: orderId }, data: { paymentStatus: status } });
  if (status === 'paid' && (o.status === 'awaiting_payment' || o.status === 'payment_failed')) {
    await moveOrder(tx, orderId, 'payment_confirmed', actor, 'Payment received in full');
  }
}

// ─── Quotes ────────────────────────────────────────────────────────────────

export async function createFinalQuote(orderId: string, lines: QuoteLineInput[], actor: Actor, reason: string | null) {
  const [services, settings] = await Promise.all([listServices({ activeOnly: false }), getSettings()]);
  return prisma.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o) return null;
    if (o.status !== 'inspection') throw new MoneyError('You can only send the final price while the order is at "Weighing and checking".');
    const q = finalQuote(lines, { fulfilment: o.fulfilment, express: o.express }, services, settings.pricing);
    const askCustomer = needsCustomerApproval(o.estimate as unknown as Estimate, q);
    await tx.quotation.updateMany({ where: { orderId, kind: 'final', status: 'sent' }, data: { status: 'declined', decidedAt: new Date() } });
    await tx.quotation.create({
      data: {
        orderId,
        kind: 'final',
        status: askCustomer ? 'sent' : 'approved',
        totalKobo: q.totalKobo,
        reason,
        createdById: actor.id,
        decidedAt: askCustomer ? null : new Date(),
        items: {
          create: [
            ...q.lines.map((l) => ({ serviceId: l.serviceId, description: l.name, quantity: new Prisma.Decimal(l.quantity), unitPriceKobo: l.unitPriceKobo!, totalKobo: l.totalKobo! })),
            ...(q.logisticsFeesKobo ? [{ serviceId: 'fee_logistics', description: 'Pickup and delivery', quantity: new Prisma.Decimal(1), unitPriceKobo: q.logisticsFeesKobo, totalKobo: q.logisticsFeesKobo }] : []),
            ...(q.expressFeeKobo ? [{ serviceId: 'fee_express', description: 'Express', quantity: new Prisma.Decimal(1), unitPriceKobo: q.expressFeeKobo, totalKobo: q.expressFeeKobo }] : []),
            ...(q.discountKobo ? [{ serviceId: 'discount', description: 'Discount', quantity: new Prisma.Decimal(1), unitPriceKobo: -q.discountKobo, totalKobo: -q.discountKobo }] : []),
            ...(q.taxKobo ? [{ serviceId: 'tax', description: settings.pricing.tax.label, quantity: new Prisma.Decimal(1), unitPriceKobo: q.taxKobo, totalKobo: q.taxKobo }] : []),
          ],
        },
      },
    });
    await tx.order.update({ where: { id: orderId }, data: { quotedTotalKobo: q.totalKobo } });
    const nairaTotal = `₦${(q.totalKobo / 100).toLocaleString('en-NG')}`;
    await moveOrder(tx, orderId, askCustomer ? 'awaiting_customer_approval' : 'awaiting_payment', actor, askCustomer ? `New price ${nairaTotal} sent to customer${reason ? `: ${reason}` : ''}` : `Price confirmed: ${nairaTotal}`);
    await settle(tx, orderId, actor);
    return getOrderInTx(tx, orderId);
  }, SERIALIZABLE);
}

export async function customerDecision(orderId: string, customerId: string, approve: boolean, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const o = await tx.order.findFirst({ where: { id: orderId, customerId } });
    if (!o) return null;
    if (o.status !== 'awaiting_customer_approval') throw new MoneyError('There is no new price waiting for you on this order.');
    const q = await tx.quotation.findFirst({ where: { orderId, kind: 'final', status: 'sent' }, orderBy: { createdAt: 'desc' } });
    if (!q) throw new MoneyError('There is no new price waiting for you on this order.');
    await tx.quotation.update({ where: { id: q.id }, data: { status: approve ? 'approved' : 'declined', decidedAt: new Date() } });
    await moveOrder(tx, orderId, approve ? 'awaiting_payment' : 'quotation_declined', actor, approve ? 'Customer agreed to the new price' : 'Customer did not agree to the new price');
    if (approve) await settle(tx, orderId, actor);
    return getOrderInTx(tx, orderId);
  }, SERIALIZABLE);
}

// ─── Payments ──────────────────────────────────────────────────────────────

const PAYABLE: OrderStatus[] = ['awaiting_payment', 'payment_failed'];
/** Cash can also be taken later (e.g. pay on delivery), once the price is final. */
const CASH_OK: OrderStatus[] = ['awaiting_payment', 'payment_failed', 'payment_confirmed', 'processing', 'quality_inspection', 'packaging', 'ready', 'out_for_delivery', 'awaiting_customer_collection', 'delivered', 'collected'];

async function balanceOf(tx: Prisma.TransactionClient, orderId: string) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: { include: { refunds: true } } } });
  if (o.quotedTotalKobo === null) throw new MoneyError('The final price has not been set yet.');
  return { order: o, balance: balanceDue(o.quotedTotalKobo, o.payments) ?? 0 };
}

export async function startOnlinePayment(orderId: string, customer: { id: string; email: string }, appUrl: string) {
  if (!paystack.paystackConfigured()) throw new MoneyError('Online payment is not set up yet. Please pay by bank transfer or cash.');
  const settings = await getSettings();
  if (!settings.acceptsOnline) throw new MoneyError('Online payment is turned off. Please pay by bank transfer or cash.');
  const { payment, order } = await prisma.$transaction(async (tx) => {
    const { order, balance } = await balanceOf(tx, orderId);
    if (order.customerId !== customer.id) throw new MoneyError('Order not found');
    if (!PAYABLE.includes(order.status as OrderStatus)) throw new MoneyError('This order is not waiting for payment.');
    if (balance <= 0) throw new MoneyError('This order is already paid.');
    // Reuse an unfinished online payment for the same amount instead of creating many.
    const open = await tx.payment.findFirst({ where: { orderId, method: 'paystack', status: 'pending', amountKobo: balance }, orderBy: { createdAt: 'desc' } });
    const payment = open ?? (await tx.payment.create({ data: { orderId, method: 'paystack', amountKobo: balance, reference: newReference('PLP'), recordedById: customer.id } }));
    return { payment, order };
  }, SERIALIZABLE);
  const init = await paystack.initializeTransaction({
    email: customer.email,
    amountKobo: payment.amountKobo,
    reference: payment.reference,
    callbackUrl: `${appUrl}/customer/orders/${order.id}?reference=${encodeURIComponent(payment.reference)}`,
    metadata: { orderId: order.id, orderNumber: order.number, paymentId: payment.id },
  });
  await prisma.paymentAttempt.create({ data: { paymentId: payment.id, status: 'pending', provider: 'paystack', raw: { step: 'initialize', access_code: init.access_code } } });
  return { authorizationUrl: init.authorization_url, reference: payment.reference };
}

/**
 * Apply Paystack's answer for one reference. Safe to call many times (callback page,
 * webhook retries): once a payment is final, later calls change nothing.
 */
export async function applyPaystackResult(reference: string, tx_: paystack.VerifiedTransaction) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { reference } });
    if (!p || p.method !== 'paystack') return { applied: false, reason: 'unknown reference' as const };
    if (p.status !== 'pending') return { applied: false, reason: 'already final' as const, orderId: p.orderId };
    const ok = tx_.status === 'success' && tx_.currency === 'NGN' && tx_.amount === p.amountKobo && tx_.reference === reference;
    await tx.paymentAttempt.create({ data: { paymentId: p.id, status: ok ? 'succeeded' : 'failed', provider: 'paystack', raw: tx_ as unknown as Prisma.InputJsonValue } });
    const system: Actor = { id: null, name: 'Paystack' };
    if (ok) {
      await tx.payment.update({ where: { id: p.id }, data: { status: 'succeeded', verifiedAt: new Date(), note: `Paystack ${tx_.channel ?? ''} #${tx_.id}`.trim() } });
      await settle(tx, p.orderId, system);
    } else if (['failed', 'abandoned', 'reversed'].includes(tx_.status) || (tx_.status === 'success' && tx_.amount !== p.amountKobo)) {
      await tx.payment.update({ where: { id: p.id }, data: { status: 'failed', note: tx_.status === 'success' ? `Amount did not match (got ${tx_.amount} kobo)` : `Paystack: ${tx_.status}` } });
      const o = await tx.order.findUniqueOrThrow({ where: { id: p.orderId }, select: { status: true } });
      if (o.status === 'awaiting_payment') await moveOrder(tx, p.orderId, 'payment_failed', system, 'Online payment did not go through');
    }
    return { applied: true, ok, orderId: p.orderId };
  }, SERIALIZABLE);
}

export async function verifyOnlinePayment(reference: string) {
  const v = await paystack.verifyTransaction(reference);
  return applyPaystackResult(reference, v);
}

export async function reportBankTransfer(orderId: string, customerId: string, amountKobo: number, customerReference: string) {
  const settings = await getSettings();
  if (!settings.acceptsBankTransfer) throw new MoneyError('Bank transfer is turned off. Please pay another way.');
  return prisma.$transaction(async (tx) => {
    const { order, balance } = await balanceOf(tx, orderId);
    if (order.customerId !== customerId) throw new MoneyError('Order not found');
    if (!PAYABLE.includes(order.status as OrderStatus)) throw new MoneyError('This order is not waiting for payment.');
    if (amountKobo > balance) throw new MoneyError('That is more than you owe on this order.');
    const waiting = await tx.payment.count({ where: { orderId, method: 'bank_transfer', status: 'pending' } });
    if (waiting) throw new MoneyError('We are still checking your last transfer. Please wait for us to confirm it.');
    await tx.payment.create({ data: { orderId, method: 'bank_transfer', amountKobo, reference: newReference('PLB'), customerReference, recordedById: customerId } });
    await notifyStaff(tx, 'payments.record', `Bank transfer to check: ${order.number}`, `₦${(amountKobo / 100).toLocaleString('en-NG')} from ${customerReference}`, '/admin/payments');
    return getOrderInTx(tx, orderId);
  }, SERIALIZABLE);
}

/** Staff confirm a bank transfer only after seeing the money in the bank account. */
export async function decideBankTransfer(paymentId: string, confirm: boolean, actor: Actor, note: string | null) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId } });
    if (!p || p.method !== 'bank_transfer') return null;
    if (p.status !== 'pending') throw new ConflictError('This transfer has already been checked.');
    await tx.payment.update({ where: { id: p.id }, data: confirm ? { status: 'succeeded', verifiedById: actor.id, verifiedAt: new Date(), note } : { status: 'failed', verifiedById: actor.id, verifiedAt: new Date(), note } });
    if (!confirm) {
      const o = await tx.order.findUniqueOrThrow({ where: { id: p.orderId }, select: { customerId: true, number: true } });
      await notify(tx, o.customerId, `${o.number}: We did not find your transfer`, note ?? 'Please check and try again, or contact us.', `/customer/orders/${p.orderId}`, p.orderId);
    }
    if (confirm) await settle(tx, p.orderId, actor);
    return getOrderInTx(tx, p.orderId);
  }, SERIALIZABLE);
}

export async function recordCash(orderId: string, amountKobo: number, actor: Actor, note: string | null) {
  const settings = await getSettings();
  if (!settings.acceptsCash) throw new MoneyError('Cash payments are turned off in Settings.');
  return prisma.$transaction(async (tx) => {
    const { order, balance } = await balanceOf(tx, orderId);
    if (!CASH_OK.includes(order.status as OrderStatus)) throw new MoneyError('You can take payment once the final price is set.');
    if (balance <= 0) throw new MoneyError('This order is already paid.');
    if (amountKobo > balance) throw new MoneyError(`That is more than the balance (₦${(balance / 100).toLocaleString('en-NG')}).`);
    await tx.payment.create({ data: { orderId, method: 'cash', amountKobo, reference: newReference('PLC'), status: 'succeeded', recordedById: actor.id, verifiedById: actor.id, verifiedAt: new Date(), note } });
    await settle(tx, orderId, actor);
    return getOrderInTx(tx, orderId);
  }, SERIALIZABLE);
}

// ─── Refunds ───────────────────────────────────────────────────────────────

export async function requestRefund(paymentId: string, amountKobo: number, reason: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId }, include: { refunds: true } });
    if (!p) return null;
    const left = refundable(p, p.refunds);
    if (left <= 0) throw new MoneyError('There is nothing left to refund on this payment.');
    if (amountKobo > left) throw new MoneyError(`You can refund at most ₦${(left / 100).toLocaleString('en-NG')} on this payment.`);
    await tx.refund.create({ data: { paymentId, amountKobo, reason, requestedById: actor.id! } });
    return getOrderInTx(tx, p.orderId);
  }, SERIALIZABLE);
}

/**
 * Only people allowed to approve refunds can do this. For an online payment we ask
 * Paystack to send the money back; for cash or transfer the owner pays it back by hand.
 */
export async function decideRefund(refundId: string, approve: boolean, actor: Actor, note: string | null) {
  const r = await prisma.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!r) return null;
  // Claim the refund first, so two people approving at once cannot send money twice.
  const claimed = await prisma.refund.updateMany({ where: { id: refundId, status: 'requested' }, data: { status: approve ? 'approved' : 'rejected', approvedById: actor.id, decidedAt: new Date() } });
  if (claimed.count === 0) throw new ConflictError('This refund has already been decided.');
  if (!approve) return getOrderInTx(prisma, r.payment.orderId);
  if (r.payment.method === 'paystack') {
    if (!paystack.paystackConfigured()) {
      await prisma.refund.update({ where: { id: refundId }, data: { status: 'requested', approvedById: null, decidedAt: null } });
      throw new MoneyError('Online payment is not set up, so we cannot send this refund through Paystack.');
    }
    try {
      await paystack.refundTransaction(r.payment.reference, r.amountKobo);
    } catch (e) {
      await prisma.refund.update({ where: { id: refundId }, data: { status: 'requested', approvedById: null, decidedAt: null } });
      throw e;
    }
  }
  return prisma.$transaction(async (tx) => {
    await tx.refund.update({ where: { id: refundId }, data: { status: 'paid' } });
    const orderId = r.payment.orderId;
    {
      await settle(tx, orderId, actor);
      const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true, paymentStatus: true } });
      // A full refund closes the order through its refund steps where the order allows it.
      if (o.paymentStatus === 'refunded' && canTransition(o.status as OrderStatus, 'refund_pending')) {
        await moveOrder(tx, orderId, 'refund_pending', actor, note || r.reason);
        await moveOrder(tx, orderId, 'refund_completed', actor, r.payment.method === 'paystack' ? 'Refund sent through Paystack' : 'Money paid back to customer');
      }
    }
    return getOrderInTx(tx, orderId);
  }, SERIALIZABLE);
}

export { PricingError };
