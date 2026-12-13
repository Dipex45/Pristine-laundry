import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { estimate, PricingError, type EstimateInput } from '../shared/pricing';
import { evaluateBooking } from '../shared/approval';
import { CUSTOMER_CANCELLABLE, ORDER_STATUSES, STATUS_LABEL, TransitionError, transition, type OrderStatus, type StatusChange } from '../shared/orderStatus';
import { can, isStaff, ROLES } from '../shared/roles';
import { toPublicSettings } from '../shared/settings';
import { endSession, hashPassword, publicUser, requireAuth, requirePermission, startSession, toSessionUser, verifyPassword } from './auth';
import * as repo from './repo';
import { ConflictError } from './repo';
import { MoneyError } from './money';
import { PaystackError } from './paystack';
import { adminMoney, customerMoney } from './moneyRoutes';
import { adminJobs, customerLogistics, JobError, riderJobs } from './logisticsRoutes';

export const api = express.Router();

const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many tries. Please wait a few minutes and try again.' } });
const writeLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

const actor = (req: Request): repo.Actor => ({ id: req.user?.id ?? null, name: req.user?.name ?? 'System' });

type Handler = (req: Request, res: Response) => Promise<unknown>;
/** Wraps async routes so every error ends up in one place. */
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

export function apiErrors(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0]?.message ?? 'Please check what you entered.' });
  if (err instanceof PricingError || err instanceof TransitionError) return res.status(400).json({ error: err.message });
  if (err instanceof ConflictError) return res.status(409).json({ error: err.message });
  if (err instanceof MoneyError || err instanceof JobError) return res.status(400).json({ error: err.message });
  if (err instanceof PaystackError) {
    console.error('[paystack]', err.message);
    return res.status(502).json({ error: 'We could not reach Paystack. Please try again in a moment.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

function todayInLagos(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
}

// ─── Health & public data ──────────────────────────────────────────────────
api.get('/health', h(async (_req, res) => {
  await repo.prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true });
}));
api.get('/settings/public', h(async (_req, res) => res.json(toPublicSettings(await repo.getSettings()))));
api.get('/services', h(async (_req, res) => res.json(await repo.listServices({ activeOnly: true }))));
api.get('/services/:slug', h(async (req, res) => {
  const s = await repo.findService(req.params.slug);
  return s && s.active ? res.json(s) : res.status(404).json({ error: 'Service not found' });
}));

// ─── Pricing ───────────────────────────────────────────────────────────────
const lineSchema = z.object({ serviceId: z.string().min(1), quantity: z.number().positive() });
const estimateSchema = z.object({
  lines: z.array(lineSchema).min(1, 'Please choose at least one service').max(20),
  fulfilment: z.enum(['dropoff', 'pickup_delivery', 'pickup_only']),
  express: z.boolean().default(false),
  promoCode: z.string().trim().max(40).optional(),
});

async function runEstimate(body: z.infer<typeof estimateSchema>) {
  const [services, settings] = await Promise.all([repo.listServices({ activeOnly: false }), repo.getSettings()]);
  const input: EstimateInput = { lines: body.lines, fulfilment: body.fulfilment, express: body.express, promotion: null };
  return { est: estimate(input, services, settings.pricing), services, settings };
}

api.post('/pricing/estimate', writeLimiter, h(async (req, res) => {
  res.json((await runEstimate(estimateSchema.parse(req.body))).est);
}));

// ─── Authentication ────────────────────────────────────────────────────────
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name').max(80),
  email: z.string().trim().toLowerCase().email('Please enter a correct email address'),
  phone: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/, 'Please enter a correct phone number'),
  password: z.string().min(8, 'Your password must be at least 8 characters').max(200),
});

api.post('/auth/register', authLimiter, h(async (req, res) => {
  const body = registerSchema.parse(req.body);
  if (await repo.findUserByEmail(body.email)) return res.status(409).json({ error: 'This email already has an account. Please sign in.' });
  const user = await repo.createUser({ name: body.name, email: body.email, phone: body.phone, passwordHash: hashPassword(body.password), role: 'customer' });
  await startSession(req, res, user.id);
  res.status(201).json({ user: publicUser(toSessionUser(user)) });
}));

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email('Please enter a correct email address'), password: z.string().min(1, 'Please enter your password') });
api.post('/auth/login', authLimiter, h(async (req, res) => {
  const body = loginSchema.parse(req.body);
  const user = await repo.findUserByEmail(body.email);
  if (!user || !user.active || !verifyPassword(body.password, user.passwordHash)) return res.status(401).json({ error: 'Wrong email or password.' });
  await startSession(req, res, user.id);
  res.json({ user: publicUser(toSessionUser(user)) });
}));

api.post('/auth/logout', h(async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
}));

api.get('/auth/me', (req, res) => res.json({ user: req.user ? publicUser(req.user) : null }));

// ─── Bookings ──────────────────────────────────────────────────────────────
const bookingSchema = estimateSchema.extend({
  areaId: z.string().nullable().default(null),
  addressLine: z.string().trim().max(200).nullable().default(null),
  landmark: z.string().trim().max(120).nullable().default(null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  slotId: z.string().nullable().default(null),
  specialGarments: z.boolean().default(false),
  instructions: z.string().trim().max(1000).nullable().default(null),
  idempotencyKey: z.string().min(8).max(80),
});

const isRetryable = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2034';
const isUniqueClash = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

api.post('/bookings', requireAuth, writeLimiter, h(async (req, res) => {
  const body = bookingSchema.parse(req.body);
  const user = req.user!;
  // Same key from the same customer (double tap, retry) returns the first order.
  const prior = await repo.findOrderByKey(user.id, body.idempotencyKey);
  if (prior) return res.status(200).json({ order: prior, alternativeSlots: [], duplicate: true });

  const needsPickup = body.fulfilment !== 'dropoff';
  if (needsPickup && !body.addressLine) return res.status(400).json({ error: 'Please enter your pickup address.' });
  const { est, services, settings } = await runEstimate(body);

  // Serializable, so two bookings cannot both take the last place in a pickup slot.
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await repo.prisma.$transaction(async (tx) => {
        const used = (slotId: string) => (body.date ? repo.countPickupsInSlot(tx, body.date, slotId) : Promise.resolve(0));
        const cap = settings.rules.slotCapacity;
        const inSlot = needsPickup && body.slotId ? await used(body.slotId) : 0;
        const free = cap === null || !needsPickup ? [] : (await Promise.all(settings.slots.map(async (s) => ({ s, n: await used(s.id) })))).filter((x) => x.s.id !== body.slotId && x.n < cap).map((x) => x.s);
        const decision = evaluateBooking(
          { fulfilment: body.fulfilment, lines: body.lines, areaId: body.areaId, date: body.date, slotId: body.slotId, specialGarments: body.specialGarments, corporate: user.roles.includes('corporate_customer'), priceComplete: est.complete },
          { services, areas: settings.areas, slots: settings.slots, rules: settings.rules, openingHours: settings.openingHours, bookingsInSlot: inSlot, freeSlotsSameDay: free, today: todayInLagos() },
        );

        const now = new Date();
        const system = { id: null, name: 'Booking system' };
        const next: OrderStatus = decision.decision === 'auto_accepted' ? 'confirmed' : decision.decision === 'review' ? 'awaiting_admin_review' : 'rejected';
        let history: StatusChange[] = [{ from: null, to: 'booking_submitted', byUserId: user.id, byName: user.name, at: now.toISOString(), note: null }];
        history = transition('booking_submitted', history, next, system, decision.reasons.join(' ') || 'Accepted automatically', now);
        if (next === 'confirmed') history = transition('confirmed', history, 'awaiting_handover', system, needsPickup ? 'Waiting for pickup' : 'Waiting for drop off at the shop', now);

        const order = await repo.insertOrder(tx, {
          customerId: user.id,
          fulfilment: body.fulfilment,
          express: body.express,
          specialGarments: body.specialGarments,
          instructions: body.instructions,
          addressLine: needsPickup ? body.addressLine : null,
          landmark: needsPickup ? body.landmark : null,
          areaId: needsPickup ? body.areaId : null,
          pickupDate: needsPickup ? body.date : null,
          slotId: needsPickup ? body.slotId : null,
          estimate: est,
          decision: decision.decision,
          reasons: decision.reasons,
          idempotencyKey: body.idempotencyKey,
          history,
        });
        return { order, alternativeSlots: decision.alternativeSlots };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json(result);
    } catch (e) {
      if (isUniqueClash(e)) {
        const dup = await repo.findOrderByKey(user.id, body.idempotencyKey);
        if (dup) return res.status(200).json({ order: dup, alternativeSlots: [], duplicate: true });
      }
      if (isRetryable(e) && attempt < 4) continue;
      throw e;
    }
  }
}));

// ─── Orders ────────────────────────────────────────────────────────────────
const statusParam = z.enum(ORDER_STATUSES).optional();

api.get('/orders', requireAuth, h(async (req, res) => {
  const u = req.user!;
  const status = statusParam.parse(typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined);
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  res.json(await repo.listOrders({ customerId: can(u.roles, 'orders.view_all') ? undefined : u.id, status, q }));
}));

api.get('/orders/:id', requireAuth, h(async (req, res) => {
  const u = req.user!;
  const o = await repo.getOrder(req.params.id, can(u.roles, 'orders.view_all') ? undefined : u.id);
  // 404 (not 403) so customers cannot guess other people's order numbers.
  return o ? res.json(o) : res.status(404).json({ error: 'Order not found' });
}));

api.post('/orders/:id/cancel', requireAuth, h(async (req, res) => {
  const o = await repo.getOrder(req.params.id, req.user!.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (!CUSTOMER_CANCELLABLE.includes(o.status)) return res.status(400).json({ error: 'We have started on this order. Please contact us to cancel it.' });
  res.json(await repo.transitionOrder(o.id, 'cancelled', actor(req), 'Cancelled by customer'));
}));

api.use(customerMoney);
api.use(customerLogistics);
api.use(riderJobs);

// ─── Admin ─────────────────────────────────────────────────────────────────
const admin = express.Router();
admin.use(adminMoney);
admin.use(adminJobs);
api.use('/admin', requireAuth, (req, res, next) => (isStaff(req.user!.roles) ? next() : res.status(403).json({ error: 'You do not have access to this.' })), admin);

admin.get('/overview', requirePermission('orders.view_all'), h(async (_req, res) => res.json(await repo.overview(todayInLagos()))));

admin.post('/bookings/:id/approve', requirePermission('bookings.approve'), h(async (req, res) => {
  const note = z.string().trim().max(300).optional().parse(req.body?.note) || 'Approved';
  const o = await repo.getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  await repo.transitionOrder(o.id, 'confirmed', actor(req), note);
  const done = await repo.transitionOrder(o.id, 'awaiting_handover', actor(req), o.fulfilment === 'dropoff' ? 'Waiting for drop off' : 'Waiting for pickup');
  await repo.audit(actor(req), 'booking.approve', 'order', o.id, `${o.number}: ${note}`);
  res.json(done);
}));

admin.post('/bookings/:id/reject', requirePermission('bookings.approve'), h(async (req, res) => {
  const reason = z.string().trim().min(3, 'Please tell the customer why').max(300).parse(req.body?.reason);
  const o = await repo.getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  const done = await repo.transitionOrder(o.id, 'rejected', actor(req), reason);
  await repo.audit(actor(req), 'booking.reject', 'order', o.id, `${o.number}: ${reason}`);
  res.json(done);
}));

// These steps happen only through quotes and payments, never by a plain button.
const MONEY_STEPS: OrderStatus[] = ['awaiting_customer_approval', 'awaiting_payment', 'payment_failed', 'payment_confirmed', 'refund_pending', 'refund_completed'];

admin.post('/orders/:id/status', requirePermission('orders.update_status'), h(async (req, res) => {
  const body = z.object({ to: z.enum(ORDER_STATUSES), note: z.string().trim().max(300).optional() }).parse(req.body);
  if (MONEY_STEPS.includes(body.to)) return res.status(400).json({ error: 'This step happens by itself when you send the final price or a payment comes in.' });
  const o = await repo.transitionOrder(req.params.id, body.to, actor(req), body.note ?? null);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  await repo.audit(actor(req), 'order.status', 'order', o.id, `${o.number}: ${STATUS_LABEL[body.to]}${body.note ? ` (${body.note})` : ''}`);
  res.json(o);
}));

admin.get('/services', requirePermission('services.manage'), h(async (_req, res) => res.json(await repo.listServices({ activeOnly: false }))));

const servicePatch = z.object({
  unitPriceKobo: z.number().int().nonnegative().max(1_000_000_000).nullable().optional(),
  minQuantity: z.number().positive().max(10_000).nullable().optional(),
  turnaroundHours: z.number().int().positive().max(24 * 60).nullable().optional(),
  expressAvailable: z.boolean().optional(),
  active: z.boolean().optional(),
  summary: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(3).max(1200).optional(),
});

admin.patch('/services/:id', requirePermission('pricing.manage'), h(async (req, res) => {
  const patch = servicePatch.parse(req.body);
  const r = await repo.updateService(req.params.id, patch, actor(req));
  if (!r) return res.status(404).json({ error: 'Service not found' });
  const fmt = (k: number | null) => (k === null ? 'not set' : `₦${(k / 100).toLocaleString('en-NG')}`);
  const changes = [
    r.before.unitPriceKobo !== r.after.unitPriceKobo && `price changed to ${fmt(r.after.unitPriceKobo)} (was ${fmt(r.before.unitPriceKobo)})`,
    r.before.active !== r.after.active && (r.after.active ? 'turned on' : 'turned off'),
    r.before.turnaroundHours !== r.after.turnaroundHours && `turnaround ${r.after.turnaroundHours ?? 'not set'} h`,
    r.before.expressAvailable !== r.after.expressAvailable && `express ${r.after.expressAvailable ? 'on' : 'off'}`,
  ].filter(Boolean);
  if (changes.length) await repo.audit(actor(req), 'service.update', 'service', r.after.id, `${r.after.name}: ${changes.join(', ')}`);
  res.json(r.after);
}));

admin.get('/settings', requirePermission('settings.manage'), h(async (_req, res) => res.json(await repo.getSettings())));

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const settingsPatch = z.object({
  phone: z.string().trim().max(30).nullable().optional(),
  whatsapp: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal('').transform(() => null)),
  instagram: z.string().trim().max(60).nullable().optional(),
  acceptsCash: z.boolean().optional(),
  acceptsBankTransfer: z.boolean().optional(),
  acceptsOnline: z.boolean().optional(),
  bankTransfer: z.object({
    bankName: z.string().trim().min(2, 'Please enter the bank name').max(60),
    accountName: z.string().trim().min(2, 'Please enter the account name').max(100),
    accountNumber: z.string().trim().regex(/^\d{10}$/, 'The account number must be 10 digits'),
  }).nullable().optional(),
  openingHours: z.record(z.string(), z.object({ open: hhmm, close: hhmm }).nullable()).optional(),
  areas: z.array(z.object({ id: z.string().min(1).max(60), name: z.string().trim().min(2).max(80), active: z.boolean() })).max(100).optional(),
  pricing: z
    .object({
      pickupFeeKobo: z.number().int().nonnegative().nullable(),
      deliveryFeeKobo: z.number().int().nonnegative().nullable(),
      express: z.object({ enabled: z.boolean(), surcharge: z.union([z.object({ type: z.literal('percent'), basisPoints: z.number().int().min(0).max(100_000) }), z.object({ type: z.literal('fixed'), amountKobo: z.number().int().nonnegative() })]).nullable() }),
      tax: z.object({ enabled: z.boolean(), basisPoints: z.number().int().min(0).max(10_000), label: z.string().trim().max(20) }),
    })
    .optional(),
  rules: z
    .object({
      outsideArea: z.enum(['review', 'reject']),
      slotCapacity: z.number().int().positive().nullable(),
      bulkWeightKg: z.number().positive().nullable(),
      bulkItemCount: z.number().int().positive().nullable(),
      reviewCorporate: z.boolean(),
      reviewSpecialGarments: z.boolean(),
      maxDaysAhead: z.number().int().min(1).max(365),
      reviewWhenPriceMissing: z.boolean(),
    })
    .optional(),
});

admin.patch('/settings', requirePermission('settings.manage'), h(async (req, res) => {
  const patch = settingsPatch.parse(req.body);
  const { openingHours, ...rest } = patch;
  const next = await repo.patchSettings({ ...rest, ...(openingHours ? { openingHours: Object.fromEntries(Object.entries(openingHours).map(([k, v]) => [Number(k), v])) } : {}) });
  await repo.audit(actor(req), 'settings.update', 'settings', null, `Changed: ${Object.keys(patch).join(', ')}`);
  res.json(next);
}));

admin.get('/customers', requirePermission('customers.view'), h(async (_req, res) => {
  const rows = await repo.listCustomers();
  res.json(rows.map((u) => ({ ...publicUser(toSessionUser(u)), orders: u._count.orders })));
}));

// ─── Staff accounts ────────────────────────────────────────────────────────
const STAFF_ROLES = ROLES.filter((r) => r !== 'owner' && r !== 'customer' && r !== 'corporate_customer') as [string, ...string[]];

admin.get('/staff', requirePermission('staff.manage'), h(async (_req, res) => {
  const rows = await repo.listStaff();
  res.json(rows.map((u) => ({ ...publicUser(toSessionUser(u)), active: u.active, title: u.staffProfile?.title ?? null })));
}));

admin.post('/staff', requirePermission('staff.manage'), h(async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2, 'Please enter their full name').max(80),
    email: z.string().trim().toLowerCase().email('Please enter a correct email address'),
    phone: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/, 'Please enter a correct phone number').nullable().optional(),
    password: z.string().min(8, 'The password must be at least 8 characters').max(200),
    role: z.enum(STAFF_ROLES),
    title: z.string().trim().max(60).nullable().optional(),
  }).parse(req.body);
  if (await repo.findUserByEmail(body.email)) return res.status(409).json({ error: 'This email already has an account.' });
  const u = await repo.createUser({ name: body.name, email: body.email, phone: body.phone ?? null, passwordHash: hashPassword(body.password), role: body.role as never, title: body.title ?? null });
  await repo.audit(actor(req), 'staff.create', 'user', u.id, `${u.name} (${body.role})`);
  res.status(201).json({ ...publicUser(toSessionUser(u)), active: u.active });
}));

admin.patch('/staff/:id', requirePermission('staff.manage'), h(async (req, res) => {
  const body = z.object({ active: z.boolean().optional(), role: z.enum(STAFF_ROLES).optional() }).parse(req.body);
  const target = await repo.findUserById(req.params.id);
  if (!target || !isStaff(repo.rolesOf(target))) return res.status(404).json({ error: 'Staff member not found' });
  if (repo.rolesOf(target).includes('owner')) return res.status(400).json({ error: 'The owner account cannot be changed here.' });
  if (body.role) await repo.setUserRole(target.id, body.role as never);
  if (body.active !== undefined) {
    await repo.setUserActive(target.id, body.active);
    // Turning someone off signs them out everywhere straight away.
    if (!body.active) await repo.deleteUserSessions(target.id);
  }
  const u = (await repo.findUserById(target.id))!;
  await repo.audit(actor(req), 'staff.update', 'user', u.id, `${u.name}: ${[body.role && `role ${body.role}`, body.active !== undefined && (body.active ? 'turned on' : 'turned off and signed out')].filter(Boolean).join(', ')}`);
  res.json({ ...publicUser(toSessionUser(u)), active: u.active });
}));

admin.get('/audit-logs', requirePermission('audit.view'), h(async (_req, res) => res.json(await repo.listAudit())));
