import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { can, type Role } from '../shared/roles';
import { requireAuth, requirePermission } from './auth';
import * as repo from './repo';
import { notify } from './updates';

type Handler = (req: Request, res: Response) => Promise<unknown>;
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const actor = (req: Request): repo.Actor => ({ id: req.user?.id ?? null, name: req.user?.name ?? 'System' });
const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a date');
const kindParam = z.enum(['pickup', 'delivery']);

export class JobError extends Error {}

/** People who can be given pickup and delivery jobs. The owner and managers can do runs too. */
const RIDER_ROLES: Role[] = ['pickup_rider', 'delivery_rider', 'owner', 'branch_manager'];

function lagosToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
}

const jobOrderSelect = {
  id: true, number: true, status: true, fulfilment: true, addressLine: true, landmark: true, instructions: true, quotedTotalKobo: true, paymentStatus: true,
  customer: { select: { name: true, phone: true } },
  area: { select: { name: true } },
  slot: { select: { id: true, label: true, start: true, end: true } },
  payments: { select: { status: true, amountKobo: true } },
} satisfies Prisma.OrderSelect;

type JobRow = {
  id: string; orderId: string; date: Date; slotId: string | null; riderId: string | null; status: string; acceptedAt: Date | null; startedAt: Date | null; completedAt: Date | null; note: string | null;
  receivedBy?: string | null;
  rider: { id: string; name: string } | null;
  order: Prisma.OrderGetPayload<{ select: typeof jobOrderSelect }>;
};

function jobDTO(kind: 'pickup' | 'delivery', j: JobRow, slots: { id: string; label: string; start: string; end: string }[]) {
  const paid = j.order.payments.filter((p) => p.status === 'succeeded').reduce((a, p) => a + p.amountKobo, 0);
  return {
    kind,
    id: j.id,
    date: j.date.toISOString().slice(0, 10),
    slot: slots.find((s) => s.id === j.slotId) ?? null,
    status: j.status,
    acceptedAt: j.acceptedAt?.toISOString() ?? null,
    startedAt: j.startedAt?.toISOString() ?? null,
    completedAt: j.completedAt?.toISOString() ?? null,
    note: j.note,
    receivedBy: j.receivedBy ?? null,
    rider: j.rider,
    order: {
      id: j.order.id, number: j.order.number, status: j.order.status, customer: j.order.customer,
      address: j.order.addressLine, landmark: j.order.landmark, area: j.order.area?.name ?? null, instructions: j.order.instructions,
      // So a rider knows if cash must be collected on delivery.
      balanceKobo: j.order.quotedTotalKobo === null ? null : Math.max(0, j.order.quotedTotalKobo - paid),
    },
  };
}

const include = { rider: { select: { id: true, name: true } }, order: { select: jobOrderSelect } } as const;

async function slotsAll() {
  return repo.prisma.timeSlot.findMany({ select: { id: true, label: true, start: true, end: true } });
}

// ─── Staff planning (under /admin) ─────────────────────────────────────────
export const adminJobs = express.Router();

adminJobs.get('/jobs', requirePermission('logistics.manage'), h(async (req, res) => {
  const date = day.parse(req.query.date || lagosToday());
  const when = new Date(date + 'T00:00:00Z');
  const [pickups, deliveries, riders, slots] = await Promise.all([
    repo.prisma.pickupSchedule.findMany({ where: { date: when, status: { not: 'cancelled' } }, include, orderBy: { createdAt: 'asc' } }),
    repo.prisma.deliverySchedule.findMany({ where: { date: when, status: { not: 'cancelled' } }, include, orderBy: { createdAt: 'asc' } }),
    repo.prisma.user.findMany({ where: { active: true, roles: { some: { role: { in: RIDER_ROLES } } } }, select: { id: true, name: true, roles: { select: { role: true } } }, orderBy: { name: 'asc' } }),
    slotsAll(),
  ]);
  res.json({
    date,
    pickups: pickups.map((j) => jobDTO('pickup', j, slots)),
    deliveries: deliveries.map((j) => jobDTO('delivery', j, slots)),
    riders: riders.map((r) => ({ id: r.id, name: r.name, roles: r.roles.map((x) => x.role) })),
    slots,
  });
}));

/** Seven days of job counts for the calendar. */
adminJobs.get('/jobs/week', requirePermission('logistics.manage'), h(async (req, res) => {
  const from = day.parse(req.query.from || lagosToday());
  const start = new Date(from + 'T00:00:00Z');
  const end = new Date(start.getTime() + 7 * 86_400_000);
  const [p, d] = await Promise.all([
    repo.prisma.pickupSchedule.findMany({ where: { date: { gte: start, lt: end }, status: { not: 'cancelled' } }, select: { date: true, slotId: true, status: true, riderId: true } }),
    repo.prisma.deliverySchedule.findMany({ where: { date: { gte: start, lt: end }, status: { not: 'cancelled' } }, select: { date: true, slotId: true, status: true, riderId: true } }),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const on = (list: typeof p) => list.filter((x) => x.date.toISOString().slice(0, 10) === key);
    const pk = on(p), dl = on(d);
    return {
      date: key,
      pickups: pk.length,
      deliveries: dl.length,
      done: [...pk, ...dl].filter((x) => x.status === 'done').length,
      unassigned: [...pk, ...dl].filter((x) => !x.riderId && x.status !== 'done').length,
      bySlot: Object.fromEntries([...new Set([...pk, ...dl].map((x) => x.slotId ?? 'none'))].map((s) => [s, [...pk, ...dl].filter((x) => (x.slotId ?? 'none') === s).length])),
    };
  });
  res.json({ from, days, slots: await slotsAll() });
}));

adminJobs.patch('/jobs/:kind/:id', requirePermission('logistics.manage'), h(async (req, res) => {
  const kind = kindParam.parse(req.params.kind);
  const body = z.object({ riderId: z.string().nullable().optional(), date: day.optional(), slotId: z.string().nullable().optional() }).parse(req.body);
  const result = await repo.prisma.$transaction(async (tx) => {
    const table = kind === 'pickup' ? tx.pickupSchedule : tx.deliverySchedule;
    const job = await (table as typeof tx.pickupSchedule).findUnique({ where: { id: req.params.id }, include: { order: { select: { number: true } } } });
    if (!job) return null;
    if (job.status === 'done' || job.status === 'cancelled') throw new JobError('This job is finished. It cannot be changed.');
    if (job.status === 'in_progress' && body.riderId !== undefined && body.riderId !== job.riderId) throw new JobError('The rider is already on the way. Ask them to stop the trip first.');
    const data: Prisma.PickupScheduleUpdateInput = {};
    if (body.date) data.date = new Date(body.date + 'T00:00:00Z');
    if (body.slotId !== undefined) data.slotId = body.slotId;
    if (body.riderId !== undefined) {
      if (body.riderId) {
        const rider = await tx.user.findFirst({ where: { id: body.riderId, active: true, roles: { some: { role: { in: RIDER_ROLES } } } } });
        if (!rider) throw new JobError('That person cannot take rider jobs.');
        data.rider = { connect: { id: rider.id } };
        data.status = 'assigned';
        data.acceptedAt = null;
        await tx.staffAssignment.create({ data: { orderId: job.orderId, userId: rider.id, kind, assignedById: req.user!.id } });
        await notify(tx, rider.id, `New ${kind} job: ${job.order.number}`, `You have a ${kind} for ${body.date ?? job.date.toISOString().slice(0, 10)}. Open My jobs to see the address.`, '/staff/assignments');
      } else {
        data.rider = { disconnect: true };
        data.status = 'scheduled';
        data.acceptedAt = null;
      }
      (data as Record<string, unknown>).assignedById = req.user!.id;
    }
    await (table as typeof tx.pickupSchedule).update({ where: { id: job.id }, data });
    return job.order.number;
  }, SERIALIZABLE);
  if (!result) return res.status(404).json({ error: 'Job not found' });
  await repo.audit(actor(req), 'job.update', kind, req.params.id, `${result}: ${Object.entries(body).map(([k, v]) => `${k} ${v ?? 'none'}`).join(', ')}`);
  res.json({ ok: true });
}));

// ─── Rider side ────────────────────────────────────────────────────────────
export const riderJobs = express.Router();

async function myJob(tx: Prisma.TransactionClient, kind: 'pickup' | 'delivery', id: string, riderId: string) {
  const table = (kind === 'pickup' ? tx.pickupSchedule : tx.deliverySchedule) as typeof tx.pickupSchedule;
  const job = await table.findUnique({ where: { id } });
  if (!job || job.riderId !== riderId) throw new JobError('This job is not yours.');
  return { job, table };
}

riderJobs.get('/staff/jobs', requireAuth, requirePermission('logistics.assigned'), h(async (req, res) => {
  const me = req.user!.id;
  const todayStart = new Date(lagosToday() + 'T00:00:00Z');
  const where = { riderId: me, OR: [{ status: { in: ['assigned' as const, 'in_progress' as const, 'scheduled' as const] } }, { status: 'done' as const, completedAt: { gte: todayStart } }] };
  const [p, d, slots] = await Promise.all([
    repo.prisma.pickupSchedule.findMany({ where, include, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] }),
    repo.prisma.deliverySchedule.findMany({ where, include, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] }),
    slotsAll(),
  ]);
  const jobs = [...p.map((j) => jobDTO('pickup', j, slots)), ...d.map((j) => jobDTO('delivery', j, slots))]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.slot?.start ?? '').localeCompare(b.slot?.start ?? ''));
  res.json(jobs);
}));

const riderAction = (fn: (tx: Prisma.TransactionClient, kind: 'pickup' | 'delivery', req: Request) => Promise<string>) =>
  h(async (req, res) => {
    const kind = kindParam.parse(req.params.kind);
    const msg = await repo.prisma.$transaction((tx) => fn(tx, kind, req), SERIALIZABLE);
    res.json({ ok: true, message: msg });
  });

riderJobs.post('/staff/jobs/:kind/:id/accept', requireAuth, requirePermission('logistics.assigned'), riderAction(async (tx, kind, req) => {
  const { job, table } = await myJob(tx, kind, req.params.id, req.user!.id);
  if (job.status !== 'assigned') throw new JobError('You can only accept a new job.');
  await table.update({ where: { id: job.id }, data: { acceptedAt: new Date() } });
  return 'Job accepted.';
}));

riderJobs.post('/staff/jobs/:kind/:id/start', requireAuth, requirePermission('logistics.assigned'), riderAction(async (tx, kind, req) => {
  const { job, table } = await myJob(tx, kind, req.params.id, req.user!.id);
  if (job.status !== 'assigned') throw new JobError('This job cannot be started now.');
  const o = await tx.order.findUniqueOrThrow({ where: { id: job.orderId }, select: { status: true } });
  if (kind === 'pickup' && o.status !== 'awaiting_handover') throw new JobError('This order is not waiting for pickup.');
  if (kind === 'delivery' && o.status !== 'ready') throw new JobError('This order is not ready for delivery yet.');
  await table.update({ where: { id: job.id }, data: { status: 'in_progress', startedAt: new Date(), acceptedAt: job.acceptedAt ?? new Date() } });
  if (kind === 'delivery') await repo.moveOrder(tx, job.orderId, 'out_for_delivery', actor(req), 'Rider started the delivery');
  return 'Trip started. Your location is shared with the customer until you finish.';
}));

riderJobs.post('/staff/jobs/:kind/:id/done', requireAuth, requirePermission('logistics.assigned'), riderAction(async (tx, kind, req) => {
  const { job, table } = await myJob(tx, kind, req.params.id, req.user!.id);
  if (job.status !== 'in_progress') throw new JobError('Start the trip first.');
  const receivedBy = z.string().trim().max(80).optional().parse(req.body?.receivedBy) || null;
  if (kind === 'delivery' && !receivedBy) throw new JobError('Please enter the name of the person who received the clothes.');
  await table.update({ where: { id: job.id }, data: { status: 'done', completedAt: new Date(), ...(kind === 'delivery' ? { receivedBy } : {}) } as Prisma.PickupScheduleUpdateInput });
  if (kind === 'pickup') await repo.moveOrder(tx, job.orderId, 'received', actor(req), 'Picked up by rider');
  else await repo.moveOrder(tx, job.orderId, 'delivered', actor(req), `Received by ${receivedBy}`);
  return kind === 'pickup' ? 'Pickup done. Please bring the clothes to the shop.' : 'Delivery done. Thank you!';
}));

riderJobs.post('/staff/jobs/:kind/:id/problem', requireAuth, requirePermission('logistics.assigned'), riderAction(async (tx, kind, req) => {
  const { job, table } = await myJob(tx, kind, req.params.id, req.user!.id);
  const note = z.string().trim().min(3, 'Please say what happened').max(300).parse(req.body?.note);
  if (job.status !== 'in_progress' && job.status !== 'assigned') throw new JobError('This job is already finished.');
  await table.update({ where: { id: job.id }, data: { status: 'assigned', startedAt: null, note } });
  if (kind === 'delivery') {
    const o = await tx.order.findUniqueOrThrow({ where: { id: job.orderId }, select: { status: true } });
    if (o.status === 'out_for_delivery') await repo.moveOrder(tx, job.orderId, 'ready', actor(req), `Delivery not completed: ${note}`);
  }
  // Tell the people who plan the jobs.
  const planners = await tx.user.findMany({ where: { active: true, roles: { some: { role: { in: ['owner', 'branch_manager', 'receptionist'] } } } }, select: { id: true } });
  const number = (await tx.order.findUniqueOrThrow({ where: { id: job.orderId }, select: { number: true } })).number;
  for (const p of planners) await notify(tx, p.id, `${kind === 'pickup' ? 'Pickup' : 'Delivery'} problem: ${number}`, note, kind === 'pickup' ? '/admin/pickups' : '/admin/deliveries');
  return 'Thanks. The shop has been told.';
}));

// ─── Live location ─────────────────────────────────────────────────────────
const locationLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });

riderJobs.post('/tracking/location', requireAuth, requirePermission('logistics.assigned'), locationLimiter, h(async (req, res) => {
  const body = z.object({ kind: kindParam, jobId: z.string().min(1), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(req.body);
  const table = (body.kind === 'pickup' ? repo.prisma.pickupSchedule : repo.prisma.deliverySchedule) as typeof repo.prisma.pickupSchedule;
  const job = await table.findUnique({ where: { id: body.jobId } });
  // Only while this rider is on an active trip for this job. Never outside a job.
  if (!job || job.riderId !== req.user!.id || job.status !== 'in_progress') return res.status(409).json({ error: 'Location is only shared during an active trip.' });
  const last = await repo.prisma.riderLocation.findFirst({ where: { riderId: req.user!.id, orderId: job.orderId }, orderBy: { at: 'desc' } });
  if (!last || Date.now() - last.at.getTime() > 10_000) {
    await repo.prisma.riderLocation.create({ data: { riderId: req.user!.id, orderId: job.orderId, lat: body.lat, lng: body.lng } });
  }
  res.json({ ok: true });
}));

export const customerLogistics = express.Router();

customerLogistics.get('/tracking/:orderId', requireAuth, h(async (req, res) => {
  const u = req.user!;
  const order = await repo.prisma.order.findFirst({ where: { id: req.params.orderId, ...(can(u.roles, 'orders.view_all') ? {} : { customerId: u.id }) }, select: { id: true } });
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const [p, d] = await Promise.all([
    repo.prisma.pickupSchedule.findFirst({ where: { orderId: order.id, status: 'in_progress' }, include: { rider: { select: { name: true, phone: true } } } }),
    repo.prisma.deliverySchedule.findFirst({ where: { orderId: order.id, status: 'in_progress' }, include: { rider: { select: { name: true, phone: true } } } }),
  ]);
  const job = d ?? p;
  if (!job) return res.json({ active: false });
  const loc = await repo.prisma.riderLocation.findFirst({ where: { orderId: order.id, riderId: job.riderId!, at: { gte: job.startedAt ?? new Date(0) } }, orderBy: { at: 'desc' } });
  res.json({
    active: true,
    kind: d ? 'delivery' : 'pickup',
    rider: { name: job.rider?.name.split(' ')[0] ?? 'Our rider', phone: job.rider?.phone ?? null },
    startedAt: job.startedAt?.toISOString() ?? null,
    location: loc && Date.now() - loc.at.getTime() < 15 * 60_000 ? { lat: loc.lat, lng: loc.lng, at: loc.at.toISOString() } : null,
  });
}));

// ─── Updates (notifications) ───────────────────────────────────────────────
customerLogistics.get('/notifications', requireAuth, h(async (req, res) => {
  const [items, unread] = await Promise.all([
    repo.prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, title: true, body: true, link: true, readAt: true, createdAt: true } }),
    repo.prisma.notification.count({ where: { userId: req.user!.id, readAt: null } }),
  ]);
  res.json({ items, unread });
}));

customerLogistics.post('/notifications/read', requireAuth, h(async (req, res) => {
  const ids = z.array(z.string()).max(100).optional().parse(req.body?.ids);
  await repo.prisma.notification.updateMany({ where: { userId: req.user!.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
  res.json({ ok: true });
}));

// ─── Saved addresses ───────────────────────────────────────────────────────
const addressBody = z.object({
  label: z.string().trim().min(1, 'Give it a name, like Home or Office').max(40),
  line: z.string().trim().min(5, 'Please enter the full address').max(200),
  landmark: z.string().trim().max(120).nullable().optional(),
  areaId: z.string().nullable().optional(),
  isDefault: z.boolean().optional(),
});

customerLogistics.get('/addresses', requireAuth, h(async (req, res) => {
  res.json(await repo.prisma.address.findMany({ where: { userId: req.user!.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }));
}));

customerLogistics.post('/addresses', requireAuth, h(async (req, res) => {
  const b = addressBody.parse(req.body);
  const count = await repo.prisma.address.count({ where: { userId: req.user!.id } });
  if (count >= 10) return res.status(400).json({ error: 'You can save up to 10 addresses.' });
  const created = await repo.prisma.$transaction(async (tx) => {
    const makeDefault = b.isDefault || count === 0;
    if (makeDefault) await tx.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    const areaOk = b.areaId ? await tx.serviceArea.findUnique({ where: { id: b.areaId } }) : null;
    return tx.address.create({ data: { userId: req.user!.id, label: b.label, line: b.line, landmark: b.landmark ?? null, areaId: areaOk ? b.areaId! : null, isDefault: makeDefault } });
  });
  res.status(201).json(created);
}));

customerLogistics.patch('/addresses/:id', requireAuth, h(async (req, res) => {
  const b = addressBody.partial().parse(req.body);
  const mine = await repo.prisma.address.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
  if (!mine) return res.status(404).json({ error: 'Address not found' });
  const updated = await repo.prisma.$transaction(async (tx) => {
    if (b.isDefault) await tx.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    return tx.address.update({ where: { id: mine.id }, data: { ...b, landmark: b.landmark === undefined ? undefined : b.landmark ?? null } });
  });
  res.json(updated);
}));

customerLogistics.delete('/addresses/:id', requireAuth, h(async (req, res) => {
  const r = await repo.prisma.address.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!r.count) return res.status(404).json({ error: 'Address not found' });
  res.json({ ok: true });
}));
