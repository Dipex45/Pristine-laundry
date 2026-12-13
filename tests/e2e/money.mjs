// Final price, payments (transfer + cash), refunds, receipts and the safety checks.
import { B, checker, client, lagosDay, ownerPassword, setTestPrices } from './helpers.mjs';

const { check, finish } = checker();
const owner = client(), ada = client(), bob = client();
await owner('/auth/login', { email: 'owner@pristine.test', password: ownerPassword() });
await setTestPrices(owner);

const stamp = Date.now();
await ada('/auth/register', { name: 'Ada Test', email: `ada${stamp}@pristine.test`, phone: '08011112222', password: 'test-pass-123' });
await bob('/auth/register', { name: 'Bob Test', email: `bob${stamp}@pristine.test`, phone: '08011113333', password: 'test-pass-123' });
const book = (c, kg, key) => c('/bookings', { lines: [{ serviceId: 'svc_wash', quantity: kg }], fulfilment: 'pickup_delivery', express: false, areaId: 'area_oja_ife', addressLine: '1 Test Street', date: lagosDay(1), slotId: 'slot_morning', idempotencyKey: key + stamp });

// Order 1: price stays the same, paid by transfer + cash.
let o1 = (await book(ada, 3, 'o1-')).json.order;
check('booking accepted with full estimate', o1.status === 'awaiting_handover' && o1.estimate.totalKobo === 400_000, `total ${o1.estimate.totalKobo}`);
check('plain button cannot jump to a money step', (await owner(`/admin/orders/${o1.id}/status`, { to: 'awaiting_payment' })).status === 400);
for (const to of ['received', 'inspection']) await owner(`/admin/orders/${o1.id}/status`, { to });
o1 = (await owner(`/admin/orders/${o1.id}/quotation`, { lines: [{ serviceId: 'svc_wash', quantity: 3 }] })).json;
check('same price goes straight to payment', o1.status === 'awaiting_payment' && o1.quotedTotalKobo === 400_000 && o1.quotation.status === 'approved');
const tooMuch = await ada('/payments/bank-transfer', { orderId: o1.id, amountKobo: 999_999, customerReference: 'Ada Test' });
check('cannot report more than owed', tooMuch.status === 400, tooMuch.json.error);
o1 = (await ada('/payments/bank-transfer', { orderId: o1.id, amountKobo: 200_000, customerReference: 'Ada Test GTB' })).json;
check('transfer recorded as waiting', o1.payments[0].status === 'pending' && o1.paymentStatus === 'unpaid');
const again = await ada('/payments/bank-transfer', { orderId: o1.id, amountKobo: 100_000, customerReference: 'Ada' });
check('second transfer blocked while first is checked', again.status === 400, again.json.error);
check('another customer cannot see the order', (await bob(`/orders/${o1.id}`)).status === 404);
check('customer cannot confirm a transfer', (await bob(`/admin/payments/${o1.payments[0].id}/confirm`, {})).status === 403);
o1 = (await owner(`/admin/payments/${o1.payments[0].id}/confirm`, {})).json;
check('confirmed transfer = part paid, still waiting', o1.paymentStatus === 'partially_paid' && o1.status === 'awaiting_payment' && o1.balanceKobo === 200_000);
check('cannot confirm the same transfer twice', (await owner(`/admin/payments/${o1.payments[0].id}/confirm`, {})).status === 409);
const overCash = await owner(`/admin/orders/${o1.id}/cash`, { amountKobo: 300_000 });
check('cash above the balance is refused', overCash.status === 400, overCash.json.error);
o1 = (await owner(`/admin/orders/${o1.id}/cash`, { amountKobo: 200_000 })).json;
check('fully paid moves the order on by itself', o1.paymentStatus === 'paid' && o1.status === 'payment_confirmed' && o1.balanceKobo === 0);
const cashPay = o1.payments.find((p) => p.method === 'cash');
const receipt = await ada(`/payments/${cashPay.id}/receipt`);
check('customer can open their receipt', receipt.status === 200 && receipt.json.payment.amountKobo === 200_000);
check('other customer cannot open it', (await bob(`/payments/${cashPay.id}/receipt`)).status === 404);

// Refund part of the cash payment.
await owner(`/admin/payments/${cashPay.id}/refunds`, { amountKobo: 50_000, reason: 'Shirt button missing' });
const tooBig = await owner(`/admin/payments/${cashPay.id}/refunds`, { amountKobo: 200_000, reason: 'Too much' });
check('refund cannot exceed what is left', tooBig.status === 400, tooBig.json.error);
const r1 = (await owner('/admin/refunds')).json.find((r) => r.payment.id === cashPay.id);
o1 = (await owner(`/admin/refunds/${r1.id}/approve`, {})).json;
check('part refund is shown, customer owes nothing more', o1.paidKobo === 400_000 && o1.refundedKobo === 50_000 && o1.balanceKobo === 0 && o1.paymentStatus === 'paid');
check('staff are not asked to collect refunded money', (await owner(`/admin/orders/${o1.id}/cash`, { amountKobo: 50_000 })).status === 400);
check('cannot approve the same refund twice', (await owner(`/admin/refunds/${r1.id}/approve`, {})).status === 409);

// Order 2: heavier than booked, customer must agree.
let o2 = (await book(bob, 2, 'o2-')).json.order;
for (const to of ['received', 'inspection']) await owner(`/admin/orders/${o2.id}/status`, { to });
o2 = (await owner(`/admin/orders/${o2.id}/quotation`, { lines: [{ serviceId: 'svc_wash', quantity: 3.5 }], reason: 'Bag was heavier' })).json;
check('changed price waits for the customer', o2.status === 'awaiting_customer_approval' && o2.quotedTotalKobo === 450_000);
check('cannot pay before agreeing', (await bob('/payments/bank-transfer', { orderId: o2.id, amountKobo: 1000, customerReference: 'Bob' })).status === 400);
check('another customer cannot agree for them', (await ada(`/orders/${o2.id}/quotation/approve`, {})).status === 404);
o2 = (await bob(`/orders/${o2.id}/quotation/approve`, {})).json;
check('customer agrees, order waits for payment', o2.status === 'awaiting_payment' && o2.quotation.status === 'approved');

// Online payment and webhook (works without a Paystack key: hidden / refused).
const opts = (await bob('/payments/options')).json;
if (!opts.online) {
  const init = await bob('/payments/initialize', { orderId: o2.id });
  check('starting online payment explains why not', init.status === 400, init.json.error);
}
const hook = await fetch(B + '/webhooks/paystack', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-paystack-signature': 'abc' }, body: '{"event":"charge.success","data":{"reference":"x"}}' });
check('unsigned webhook is refused', hook.status === 401);

// Expenses.
check('expense saved', (await owner('/admin/expenses', { category: 'Detergent and soap', amountKobo: 1_500_000, spentOn: lagosDay(0) })).status === 201);
check('customer cannot see expenses', (await bob('/admin/expenses')).status === 403);

const audit = (await owner('/admin/audit-logs')).json.map((a) => a.action);
check('money actions are in the activity log', ['order.quote', 'payment.cash', 'payment.transfer_confirmed', 'refund.request', 'refund.approve', 'expense.create'].every((a) => audit.includes(a)));
finish();
