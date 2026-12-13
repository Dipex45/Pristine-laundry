/**
 * All database access for the API. Routes call these functions only, so the rest of the
 * app never talks to Prisma directly.
 */
import { Prisma, type Role } from '@prisma/client';
import type { Service } from '../shared/catalog';
import type { BusinessSettings } from '../shared/settings';
import { transition as checkTransition, type OrderStatus, type StatusChange } from '../shared/orderStatus';
import type { Estimate, Fulfilment } from '../shared/pricing';
import type { ApprovalDecision } from '../shared/approval';
import { amountPaid, amountRefunded, balanceDue } from '../shared/payments';
import { prisma } from './db/client';
import { DEFAULT_BRANCH_ID } from './db/seed';
import { onStatusChange } from './updates';

export type Actor = { id: string | null; name: string };

// ─── Settings ──────────────────────────────────────────────────────────────

type SettingsDoc = Omit<BusinessSettings, 'branches' | 'areas' | 'slots'>;

export async function getSettings(): Promise<BusinessSettings> {
  const [doc, branches, areas, slots] = await Promise.all([
    prisma.businessSetting.findUniqueOrThrow({ where: { key: 'business' } }),
    prisma.branch.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.serviceArea.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.timeSlot.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
  ]);
  const value = doc.value as unknown as SettingsDoc;
  return {
    ...value,
    branches: branches.map((b) => ({ id: b.id, name: b.name, address: b.address, city: b.city, state: b.state, active: b.active })),
    areas: areas.map((a) => ({ id: a.id, name: a.name, active: a.active })),
    slots: slots.map((t) => ({ id: t.id, label: t.label, start: t.start, end: t.end })),
  };
}

export async function patchSettings(patch: Partial<BusinessSettings>) {
  const { areas, branches: _b, slots: _s, ...rest } = patch;
  await prisma.$transaction(async (tx) => {
    if (Object.keys(rest).length) {
      const doc = await tx.businessSetting.findUniqueOrThrow({ where: { key: 'business' } });
      await tx.businessSetting.update({ where: { key: 'business' }, data: { value: { ...(doc.value as object), ...rest } as object } });
    }
    if (areas) {
      for (const [i, a] of areas.entries()) {
        await tx.serviceArea.upsert({
          where: { id: a.id },
          create: { id: a.id, branchId: DEFAULT_BRANCH_ID, name: a.name, active: a.active, sortOrder: i },
          update: { name: a.name, active: a.active, sortOrder: i },
        });
      }
    }
  });
  return getSettings();
}

// ─── Services ──────────────────────────────────────────────────────────────

const serviceInclude = {
  category: true,
  prices: { where: { branchId: null }, orderBy: { effectiveFrom: 'desc' as const }, take: 1 },
} satisfies Prisma.ServiceInclude;

type ServiceRow = Prisma.ServiceGetPayload<{ include: typeof serviceInclude }>;

function toService(s: ServiceRow): Service {
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    category: s.category.name,
    summary: s.summary,
    description: s.description,
    pricingMethod: s.pricingMethod,
    unitPriceKobo: s.prices[0]?.unitPriceKobo ?? null,
    minQuantity: s.minQuantity === null ? null : Number(s.minQuantity),
    turnaroundHours: s.turnaroundHours,
    expressAvailable: s.expressAvailable,
    active: s.active,
    symbols: s.symbols as Service['symbols'],
    examples: s.examples,
    sortOrder: s.sortOrder,
  };
}

export async function listServices({ activeOnly }: { activeOnly: boolean }) {
  const rows = await prisma.service.findMany({ where: activeOnly ? { active: true } : undefined, include: serviceInclude, orderBy: { sortOrder: 'asc' } });
  return rows.map(toService);
}

export async function findService(slugOrId: string) {
  const row = await prisma.service.findFirst({ where: { OR: [{ slug: slugOrId }, { id: slugOrId }] }, include: serviceInclude });
  return row ? toService(row) : null;
}

export async function updateService(id: string, patch: Partial<Pick<Service, 'unitPriceKobo' | 'minQuantity' | 'turnaroundHours' | 'expressAvailable' | 'active' | 'summary' | 'description'>>, actor: Actor) {
  const before = await findService(id);
  if (!before) return null;
  const { unitPriceKobo, ...fields } = patch;
  await prisma.$transaction(async (tx) => {
    if (Object.keys(fields).length) await tx.service.update({ where: { id }, data: fields });
    // A price change adds a new history row; old orders keep their own snapshot.
    if (unitPriceKobo !== undefined && unitPriceKobo !== before.unitPriceKobo) {
      await tx.servicePrice.create({ data: { serviceId: id, branchId: null, unitPriceKobo, createdById: actor.id } });
    }
  });
  return { before, after: (await findService(id))! };
}

// ─── Users & sessions ──────────────────────────────────────────────────────

const userInclude = { roles: true } satisfies Prisma.UserInclude;
export type UserWithRoles = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export function rolesOf(u: UserWithRoles): Role[] {
  return [...new Set(u.roles.map((r) => r.role))];
}

export function findUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email }, include: userInclude });
}

export function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id }, include: userInclude });
}

export async function createUser(input: { name: string; email: string; phone: string | null; passwordHash: string; role: Role; title?: string | null }) {
  const staff = input.role !== 'customer' && input.role !== 'corporate_customer';
  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash: input.passwordHash,
      roles: { create: { role: input.role } },
      ...(staff ? { staffProfile: { create: { branchId: DEFAULT_BRANCH_ID, title: input.title ?? null } } } : { customerProfile: { create: {} } }),
    },
    include: userInclude,
  });
}

export async function setUserRole(userId: string, role: Role) {
  await prisma.$transaction([prisma.userRole.deleteMany({ where: { userId } }), prisma.userRole.create({ data: { userId, role } })]);
  return findUserById(userId);
}

export function setUserActive(userId: string, active: boolean) {
  return prisma.user.update({ where: { id: userId }, data: { active }, include: userInclude });
}

export async function listCustomers() {
  const rows = await prisma.user.findMany({
    where: { roles: { some: { role: { in: ['customer', 'corporate_customer'] } } } },
    include: { ...userInclude, _count: { select: { orders: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return rows;
}

export function listStaff() {
  return prisma.user.findMany({
    where: { roles: { some: { role: { notIn: ['customer', 'corporate_customer'] } } } },
    include: { ...userInclude, staffProfile: true },
    orderBy: { createdAt: 'asc' },
  });
}

export function createSession(tokenHash: string, userId: string, expiresAt: Date, userAgent: string | null) {
  return prisma.session.create({ data: { tokenHash, userId, expiresAt, userAgent } });
}

export function findSession(tokenHash: string) {
  return prisma.session.findFirst({ where: { tokenHash, expiresAt: { gt: new Date() }, user: { active: true } }, include: { user: { include: userInclude } } });
}

export function deleteSession(tokenHash: string) {
  return prisma.session.deleteMany({ where: { tokenHash } });
}

export function deleteUserSessions(userId: string) {
  return prisma.session.deleteMany({ where: { userId } });
}

// ─── Orders ────────────────────────────────────────────────────────────────

export const orderInclude = {
  items: true,
  history: { orderBy: { at: 'asc' as const } },
  customer: { select: { id: true, name: true, phone: true, email: true } },
  payments: { include: { refunds: true }, orderBy: { createdAt: 'asc' as const } },
  quotations: { where: { kind: 'final' as const }, include: { items: true }, orderBy: { createdAt: 'desc' as const }, take: 1 },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** The order shape the website uses (unchanged from the first milestone). */
export function toOrderDTO(o: OrderRow) {
  return {
    id: o.id,
    number: o.number,
    customerId: o.customerId,
    branchId: o.branchId,
    fulfilment: o.fulfilment as Fulfilment,
    lines: o.items.map((i) => ({ serviceId: i.serviceId, name: i.serviceName, method: i.pricingMethod, quantity: Number(i.quantity), unitPriceKobo: i.unitPriceKobo })),
    express: o.express,
    specialGarments: o.specialGarments,
    instructions: o.instructions,
    address: o.addressLine ? { line: o.addressLine, landmark: o.landmark, areaId: o.areaId } : null,
    pickup: o.pickupDate && o.slotId ? { date: o.pickupDate.toISOString().slice(0, 10), slotId: o.slotId } : null,
    estimate: o.estimate as unknown as Estimate,
    approval: { decision: o.approvalDecision as ApprovalDecision, reasons: o.approvalReasons },
    status: o.status as OrderStatus,
    history: o.history.map<StatusChange>((h) => ({ from: h.fromStatus as OrderStatus | null, to: h.toStatus as OrderStatus, byUserId: h.byUserId, byName: h.byName, at: h.at.toISOString(), note: h.note })),
    paymentStatus: o.paymentStatus,
    ...moneySummary(o),
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    customer: o.customer,
  };
}
export type OrderDTO = ReturnType<typeof toOrderDTO>;

function moneySummary(o: OrderRow) {
  const payments = o.payments.map((p) => ({
    id: p.id, method: p.method, amountKobo: p.amountKobo, status: p.status, reference: p.reference,
    customerReference: p.customerReference, note: p.note, createdAt: p.createdAt.toISOString(), verifiedAt: p.verifiedAt?.toISOString() ?? null,
    refunds: p.refunds.map((r) => ({ id: r.id, amountKobo: r.amountKobo, reason: r.reason, status: r.status, createdAt: r.createdAt.toISOString() })),
  }));
  const refunds = o.payments.flatMap((p) => p.refunds);
  const q = o.quotations[0];
  return {
    quotedTotalKobo: o.quotedTotalKobo,
    paidKobo: amountPaid(o.payments),
    refundedKobo: amountRefunded(refunds),
    balanceKobo: balanceDue(o.quotedTotalKobo, o.payments),
    payments,
    quotation: q
      ? { id: q.id, status: q.status, totalKobo: q.totalKobo, reason: q.reason, createdAt: q.createdAt.toISOString(), items: q.items.map((i) => ({ serviceId: i.serviceId, description: i.description, quantity: Number(i.quantity), unitPriceKobo: i.unitPriceKobo, totalKobo: i.totalKobo })) }
      : null,
  };
}

const BOOKED_STATUSES: OrderStatus[] = ['confirmed', 'awaiting_handover'];

export function countPickupsInSlot(tx: Prisma.TransactionClient, date: string, slotId: string) {
  return tx.order.count({ where: { pickupDate: new Date(date + 'T00:00:00Z'), slotId, status: { in: BOOKED_STATUSES } } });
}

export async function findOrderByKey(customerId: string, idempotencyKey: string) {
  const o = await prisma.order.findUnique({ where: { customerId_idempotencyKey: { customerId, idempotencyKey } }, include: orderInclude });
  return o ? toOrderDTO(o) : null;
}

export interface NewOrder {
  customerId: string;
  fulfilment: Fulfilment;
  express: boolean;
  specialGarments: boolean;
  instructions: string | null;
  addressLine: string | null;
  landmark: string | null;
  areaId: string | null;
  pickupDate: string | null;
  slotId: string | null;
  estimate: Estimate;
  decision: ApprovalDecision;
  reasons: string[];
  idempotencyKey: string;
  history: StatusChange[];
}

export async function insertOrder(tx: Prisma.TransactionClient, o: NewOrder) {
  const year = new Date().getFullYear();
  const counter = await tx.counter.upsert({ where: { key: `order-${year}` }, create: { key: `order-${year}`, value: 1 }, update: { value: { increment: 1 } } });
  const areaOk = o.areaId ? await tx.serviceArea.findUnique({ where: { id: o.areaId } }) : null;
  const created = await tx.order.create({
    data: {
      number: `PL-${year}-${String(counter.value).padStart(5, '0')}`,
      customerId: o.customerId,
      branchId: DEFAULT_BRANCH_ID,
      fulfilment: o.fulfilment,
      express: o.express,
      specialGarments: o.specialGarments,
      instructions: o.instructions,
      addressLine: o.addressLine,
      landmark: o.landmark,
      areaId: areaOk ? o.areaId : null,
      pickupDate: o.pickupDate ? new Date(o.pickupDate + 'T00:00:00Z') : null,
      slotId: o.slotId,
      status: o.history[o.history.length - 1].to,
      approvalDecision: o.decision,
      approvalReasons: o.reasons,
      estimate: o.estimate as unknown as Prisma.InputJsonValue,
      idempotencyKey: o.idempotencyKey,
      items: {
        create: o.estimate.lines.map((l) => ({ serviceId: l.serviceId, serviceName: l.name, pricingMethod: l.method, quantity: new Prisma.Decimal(l.quantity), unitPriceKobo: l.unitPriceKobo })),
      },
      history: {
        create: o.history.map((h) => ({ fromStatus: h.from, toStatus: h.to, byUserId: h.byUserId, byName: h.byName, note: h.note, at: new Date(h.at) })),
      },
    },
    include: orderInclude,
  });
  // The booking's first real step (confirmed, review or rejected) sends the customer an update.
  const last = o.history[o.history.length - 1];
  await onStatusChange(tx, created.id, last.to, last.note);
  return toOrderDTO(created);
}

export async function listOrders(filter: { customerId?: string; status?: OrderStatus; q?: string }) {
  const q = filter.q?.trim();
  const rows = await prisma.order.findMany({
    where: {
      customerId: filter.customerId,
      status: filter.status,
      ...(q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { customer: { name: { contains: q, mode: 'insensitive' } } }] } : {}),
    },
    include: orderInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return rows.map(toOrderDTO);
}

export async function getOrder(idOrNumber: string, customerId?: string) {
  const o = await prisma.order.findFirst({ where: { OR: [{ id: idOrNumber }, { number: idOrNumber }], customerId }, include: orderInclude });
  return o ? toOrderDTO(o) : null;
}

export class ConflictError extends Error {}

/**
 * Moves an order along the state machine. The update only succeeds if the order is still
 * in the status we read, so two staff clicking at once cannot both win.
 */
export async function transitionOrder(id: string, to: OrderStatus, actor: Actor, note: string | null, extra: Prisma.OrderUpdateManyMutationInput = {}) {
  return prisma.$transaction(async (tx) => {
    const moved = await moveOrder(tx, id, to, actor, note, extra);
    if (!moved) return null;
    return toOrderDTO(await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude }));
  });
}

/** Moves an order one step inside an existing transaction. Returns false if the order does not exist. */
export async function moveOrder(tx: Prisma.TransactionClient, id: string, to: OrderStatus, actor: Actor, note: string | null, extra: Prisma.OrderUpdateManyMutationInput = {}) {
  const o = await tx.order.findUnique({ where: { id }, select: { status: true } });
  if (!o) return false;
  const from = o.status as OrderStatus;
  checkTransition(from, [], to, actor, note); // throws TransitionError if not allowed
  const r = await tx.order.updateMany({ where: { id, status: from }, data: { status: to, ...extra } });
  if (r.count === 0) throw new ConflictError('Someone else just updated this order. Please refresh and try again.');
  await tx.orderStatusHistory.create({ data: { orderId: id, fromStatus: from, toStatus: to, byUserId: actor.id, byName: actor.name, note } });
  await onStatusChange(tx, id, to, note);
  return true;
}

export async function getOrderInTx(tx: Prisma.TransactionClient, id: string) {
  return toOrderDTO(await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude }));
}

// ─── Audit & overview ──────────────────────────────────────────────────────

export function audit(actor: Actor, action: string, entity: string, entityId: string | null, detail: string | null = null) {
  return prisma.auditLog.create({ data: { userId: actor.id, userName: actor.name, action, entity, entityId, detail } });
}

export function listAudit() {
  return prisma.auditLog.findMany({ orderBy: { at: 'desc' }, take: 300 });
}

export async function overview(today: string) {
  const closed: OrderStatus[] = ['completed', 'cancelled', 'rejected', 'refund_completed'];
  const [totalOrders, activeOrders, awaitingReview, customers, todaysPickups, awaitingPayment, awaitingApproval, inQuality, services, recent] = await Promise.all([
    prisma.order.count(),
    prisma.order.count({ where: { status: { notIn: closed } } }),
    prisma.order.count({ where: { status: 'awaiting_admin_review' } }),
    prisma.user.count({ where: { roles: { some: { role: { in: ['customer', 'corporate_customer'] } } } } }),
    prisma.order.count({ where: { pickupDate: new Date(today + 'T00:00:00Z'), status: 'awaiting_handover' } }),
    prisma.order.count({ where: { status: 'awaiting_payment' } }),
    prisma.order.count({ where: { status: 'awaiting_customer_approval' } }),
    prisma.order.count({ where: { status: 'quality_inspection' } }),
    listServices({ activeOnly: true }),
    prisma.order.findMany({ include: orderInclude, orderBy: { createdAt: 'desc' }, take: 6 }),
  ]);
  return {
    totalOrders, activeOrders, awaitingReview, customers, todaysPickups, awaitingPayment, awaitingApproval, inQuality,
    pricesMissing: services.filter((s) => s.unitPriceKobo === null).length,
    recent: recent.map(toOrderDTO),
  };
}

export { prisma };
