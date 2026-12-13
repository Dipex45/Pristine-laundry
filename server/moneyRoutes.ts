import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { can } from '../shared/roles';
import { requireAuth, requirePermission } from './auth';
import * as money from './money';
import * as paystack from './paystack';
import * as repo from './repo';

type Handler = (req: Request, res: Response) => Promise<unknown>;
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const actor = (req: Request): repo.Actor => ({ id: req.user?.id ?? null, name: req.user?.name ?? 'System' });
const kobo = z.number().int().positive().max(1_000_000_000);

function appUrl(req: Request) {
  return (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

// ─── Customer side ─────────────────────────────────────────────────────────
export const customerMoney = express.Router();

customerMoney.get('/payments/options', h(async (_req, res) => {
  const s = await repo.getSettings();
  res.json({
    online: s.acceptsOnline && paystack.paystackConfigured(),
    onlineMode: paystack.paystackMode(),
    bankTransfer: s.acceptsBankTransfer,
    bankDetails: s.acceptsBankTransfer ? s.bankTransfer : null,
    cash: s.acceptsCash,
  });
}));

customerMoney.post('/orders/:id/quotation/:decision', requireAuth, h(async (req, res) => {
  const decision = z.enum(['approve', 'decline']).parse(req.params.decision);
  const o = await money.customerDecision(req.params.id, req.user!.id, decision === 'approve', actor(req));
  return o ? res.json(o) : res.status(404).json({ error: 'Order not found' });
}));

customerMoney.post('/payments/initialize', requireAuth, h(async (req, res) => {
  const { orderId } = z.object({ orderId: z.string().min(1) }).parse(req.body);
  res.json(await money.startOnlinePayment(orderId, { id: req.user!.id, email: req.user!.email }, appUrl(req)));
}));

customerMoney.get('/payments/verify/:reference', requireAuth, h(async (req, res) => {
  const p = await repo.prisma.payment.findUnique({ where: { reference: req.params.reference }, include: { order: { select: { customerId: true } } } });
  if (!p || (p.order.customerId !== req.user!.id && !can(req.user!.roles, 'payments.view'))) return res.status(404).json({ error: 'Payment not found' });
  if (p.status === 'pending' && p.method === 'paystack') await money.verifyOnlinePayment(p.reference);
  const after = await repo.prisma.payment.findUniqueOrThrow({ where: { id: p.id } });
  res.json({ status: after.status, order: await repo.getOrder(p.orderId) });
}));

customerMoney.post('/payments/bank-transfer', requireAuth, h(async (req, res) => {
  const body = z.object({
    orderId: z.string().min(1),
    amountKobo: kobo,
    customerReference: z.string().trim().min(2, 'Please tell us the name on the account you paid from, or the transfer reference').max(120),
  }).parse(req.body);
  res.json(await money.reportBankTransfer(body.orderId, req.user!.id, body.amountKobo, body.customerReference));
}));

customerMoney.get('/payments', requireAuth, h(async (req, res) => {
  const rows = await repo.prisma.payment.findMany({
    where: { order: { customerId: req.user!.id } },
    include: { order: { select: { id: true, number: true } }, refunds: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  res.json(rows);
}));

/** Receipt data. Only for confirmed payments, and only for the customer or payment staff. */
customerMoney.get('/payments/:id/receipt', requireAuth, h(async (req, res) => {
  const p = await repo.prisma.payment.findUnique({ where: { id: req.params.id }, include: { refunds: true } });
  if (!p || p.status !== 'succeeded') return res.status(404).json({ error: 'Receipt not found' });
  const order = await repo.getOrder(p.orderId);
  if (!order || (order.customerId !== req.user!.id && !can(req.user!.roles, 'payments.view'))) return res.status(404).json({ error: 'Receipt not found' });
  const settings = await repo.getSettings();
  res.json({
    payment: { id: p.id, reference: p.reference, method: p.method, amountKobo: p.amountKobo, paidAt: (p.verifiedAt ?? p.createdAt).toISOString(), refunds: p.refunds.filter((r) => r.status === 'paid').map((r) => ({ amountKobo: r.amountKobo, reason: r.reason })) },
    order: { id: order.id, number: order.number, customer: order.customer, quotation: order.quotation, quotedTotalKobo: order.quotedTotalKobo, paidKobo: order.paidKobo, balanceKobo: order.balanceKobo },
    business: { name: settings.businessName, branch: settings.branches[0], phone: settings.phone, email: settings.email },
  });
}));

// ─── Staff side (mounted under /admin, already staff-only) ─────────────────
export const adminMoney = express.Router();

adminMoney.post('/orders/:id/quotation', requirePermission('orders.edit_price'), h(async (req, res) => {
  const body = z.object({
    lines: z.array(z.object({ serviceId: z.string().min(1), quantity: z.number().positive(), unitPriceKobo: z.number().int().nonnegative().nullable().optional() })).min(1, 'Add at least one item').max(20),
    reason: z.string().trim().max(300).nullable().optional(),
  }).parse(req.body);
  const o = await money.createFinalQuote(req.params.id, body.lines, actor(req), body.reason ?? null);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  await repo.audit(actor(req), 'order.quote', 'order', o.id, `${o.number}: final price ₦${((o.quotedTotalKobo ?? 0) / 100).toLocaleString('en-NG')}`);
  res.json(o);
}));

adminMoney.post('/orders/:id/cash', requirePermission('payments.record'), h(async (req, res) => {
  const body = z.object({ amountKobo: kobo, note: z.string().trim().max(200).nullable().optional() }).parse(req.body);
  const o = await money.recordCash(req.params.id, body.amountKobo, actor(req), body.note ?? null);
  await repo.audit(actor(req), 'payment.cash', 'order', o.id, `${o.number}: cash ₦${(body.amountKobo / 100).toLocaleString('en-NG')}`);
  res.json(o);
}));

adminMoney.post('/payments/:id/:decision(confirm|reject)', requirePermission('payments.record'), h(async (req, res) => {
  const confirm = req.params.decision === 'confirm';
  const note = z.string().trim().max(200).nullable().optional().parse(req.body?.note) ?? null;
  if (!confirm && !note) return res.status(400).json({ error: 'Please say why (the customer will see this).' });
  const o = await money.decideBankTransfer(req.params.id, confirm, actor(req), note);
  if (!o) return res.status(404).json({ error: 'Payment not found' });
  await repo.audit(actor(req), confirm ? 'payment.transfer_confirmed' : 'payment.transfer_rejected', 'payment', req.params.id, `${o.number}${note ? `: ${note}` : ''}`);
  res.json(o);
}));

adminMoney.get('/payments', requirePermission('payments.view'), h(async (req, res) => {
  const status = z.enum(['pending', 'succeeded', 'failed']).optional().parse(req.query.status || undefined);
  const method = z.enum(['paystack', 'bank_transfer', 'cash']).optional().parse(req.query.method || undefined);
  const rows = await repo.prisma.payment.findMany({
    where: { status, method },
    include: { order: { select: { id: true, number: true, customer: { select: { name: true, phone: true } } } }, refunds: true },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const totals = await repo.prisma.payment.groupBy({ by: ['method'], where: { status: 'succeeded', verifiedAt: { gte: since } }, _sum: { amountKobo: true } });
  res.json({ payments: rows, today: totals.map((t) => ({ method: t.method, amountKobo: t._sum.amountKobo ?? 0 })), onlineMode: paystack.paystackMode() });
}));

adminMoney.post('/payments/:id/refunds', requirePermission('payments.record'), h(async (req, res) => {
  const body = z.object({ amountKobo: kobo, reason: z.string().trim().min(3, 'Please give a reason').max(300) }).parse(req.body);
  const o = await money.requestRefund(req.params.id, body.amountKobo, body.reason, actor(req));
  if (!o) return res.status(404).json({ error: 'Payment not found' });
  await repo.audit(actor(req), 'refund.request', 'payment', req.params.id, `${o.number}: ₦${(body.amountKobo / 100).toLocaleString('en-NG')} (${body.reason})`);
  res.json(o);
}));

adminMoney.get('/refunds', requirePermission('payments.view'), h(async (_req, res) => {
  res.json(await repo.prisma.refund.findMany({ include: { payment: { include: { order: { select: { id: true, number: true, customer: { select: { name: true } } } } } } }, orderBy: { createdAt: 'desc' }, take: 200 }));
}));

adminMoney.post('/refunds/:id/:decision(approve|reject)', requirePermission('refunds.approve'), h(async (req, res) => {
  const approve = req.params.decision === 'approve';
  const note = z.string().trim().max(200).nullable().optional().parse(req.body?.note) ?? null;
  const o = await money.decideRefund(req.params.id, approve, actor(req), note);
  if (!o) return res.status(404).json({ error: 'Refund not found' });
  await repo.audit(actor(req), approve ? 'refund.approve' : 'refund.reject', 'refund', req.params.id, o.number);
  res.json(o);
}));

// ─── Expenses ──────────────────────────────────────────────────────────────
adminMoney.get('/expenses', requirePermission('reports.financial'), h(async (_req, res) => {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  const [rows, month] = await Promise.all([
    repo.prisma.expense.findMany({ include: { createdBy: { select: { name: true } } }, orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }], take: 200 }),
    repo.prisma.expense.aggregate({ where: { spentOn: { gte: start } }, _sum: { amountKobo: true } }),
  ]);
  res.json({ expenses: rows, monthTotalKobo: month._sum.amountKobo ?? 0 });
}));

adminMoney.post('/expenses', requirePermission('reports.financial'), h(async (req, res) => {
  const body = z.object({
    category: z.string().trim().min(2, 'Please choose what it was for').max(60),
    amountKobo: kobo,
    note: z.string().trim().max(300).nullable().optional(),
    spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a date'),
  }).parse(req.body);
  const e = await repo.prisma.expense.create({ data: { branchId: 'br_oja_ife', category: body.category, amountKobo: body.amountKobo, note: body.note ?? null, spentOn: new Date(body.spentOn + 'T00:00:00Z'), createdById: req.user!.id } });
  await repo.audit(actor(req), 'expense.create', 'expense', e.id, `${body.category}: ₦${(body.amountKobo / 100).toLocaleString('en-NG')}`);
  res.status(201).json(e);
}));

// ─── Paystack webhook (mounted in index.ts with the raw body) ──────────────
export async function paystackWebhook(req: Request, res: Response) {
  const raw = req.body as Buffer;
  if (!Buffer.isBuffer(raw) || !paystack.validWebhookSignature(raw, req.get('x-paystack-signature'))) return res.status(401).end();
  let event: { event?: string; data?: { id?: number; reference?: string } };
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.status(400).end();
  }
  const eventId = `${event.event}:${event.data?.id ?? event.data?.reference ?? 'unknown'}`;
  // Each event is handled once, however many times Paystack retries it.
  const seen = await repo.prisma.webhookEvent.findUnique({ where: { provider_eventId: { provider: 'paystack', eventId } } });
  if (seen?.processedAt) return res.status(200).end();
  if (!seen) await repo.prisma.webhookEvent.create({ data: { provider: 'paystack', eventId } }).catch(() => undefined);
  try {
    if (event.event === 'charge.success' && event.data?.reference) {
      // Do not trust the webhook body alone: ask Paystack again for the real status.
      await money.verifyOnlinePayment(event.data.reference);
    }
    await repo.prisma.webhookEvent.update({ where: { provider_eventId: { provider: 'paystack', eventId } }, data: { processedAt: new Date() } });
    res.status(200).end();
  } catch (e) {
    console.error('[paystack webhook]', e);
    res.status(500).end(); // Paystack will retry later.
  }
}
