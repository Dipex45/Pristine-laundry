/**
 * First-run data: the Oja Ife branch, its pickup area and time slots, the six services
 * from the spec (with NO prices: the owner sets them), default settings and the owner.
 * Safe to run on every start: it only fills in what is missing.
 */
import { DEFAULT_SERVICES } from '../../shared/catalog';
import { DEFAULT_SETTINGS } from '../../shared/settings';
import { hashPassword } from '../auth';
import { prisma } from './client';

export const DEFAULT_BRANCH_ID = 'br_oja_ife';

export async function seed() {
  const s = DEFAULT_SETTINGS;
  const b = s.branches[0];
  await prisma.branch.upsert({ where: { id: DEFAULT_BRANCH_ID }, create: { id: DEFAULT_BRANCH_ID, name: b.name, address: b.address, city: b.city, state: b.state }, update: {} });

  if ((await prisma.serviceArea.count()) === 0) {
    await prisma.serviceArea.createMany({ data: s.areas.map((a, i) => ({ id: a.id, branchId: DEFAULT_BRANCH_ID, name: a.name, active: a.active, sortOrder: i })) });
  }
  if ((await prisma.timeSlot.count()) === 0) {
    await prisma.timeSlot.createMany({ data: s.slots.map((t, i) => ({ id: t.id, branchId: DEFAULT_BRANCH_ID, label: t.label, start: t.start, end: t.end, sortOrder: i })) });
  }

  if ((await prisma.service.count()) === 0) {
    const categories = [...new Set(DEFAULT_SERVICES.map((x) => x.category))];
    for (const [i, name] of categories.entries()) {
      await prisma.serviceCategory.upsert({ where: { name }, create: { name, sortOrder: i }, update: {} });
    }
    const cats = await prisma.serviceCategory.findMany();
    for (const svc of DEFAULT_SERVICES) {
      await prisma.service.create({
        data: {
          id: svc.id,
          slug: svc.slug,
          name: svc.name,
          categoryId: cats.find((c) => c.name === svc.category)!.id,
          summary: svc.summary,
          description: svc.description,
          pricingMethod: svc.pricingMethod,
          minQuantity: svc.minQuantity,
          turnaroundHours: svc.turnaroundHours,
          expressAvailable: svc.expressAvailable,
          active: svc.active,
          symbols: svc.symbols,
          examples: svc.examples,
          sortOrder: svc.sortOrder,
        },
      });
    }
    console.log('[db] Added the six services (no prices yet)');
  }

  const existing = await prisma.businessSetting.findUnique({ where: { key: 'business' } });
  if (!existing) {
    const { branches: _b, areas: _a, slots: _s, ...doc } = s;
    await prisma.businessSetting.create({ data: { key: 'business', value: doc as object } });
  }

  await ensureOwner();
}

async function ensureOwner() {
  if (await prisma.userRole.findFirst({ where: { role: 'owner' } })) return;
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) {
    console.warn('[auth] No owner account yet. Set OWNER_EMAIL and OWNER_PASSWORD in .env and restart.');
    return;
  }
  const taken = await prisma.user.findUnique({ where: { email } });
  if (taken) {
    await prisma.userRole.create({ data: { userId: taken.id, role: 'owner' } });
  } else {
    await prisma.user.create({
      data: { name: process.env.OWNER_NAME || 'Owner', email, passwordHash: hashPassword(password), roles: { create: { role: 'owner' } }, staffProfile: { create: { branchId: DEFAULT_BRANCH_ID, title: 'Owner' } } },
    });
  }
  console.log(`[auth] Owner account ready for ${email}`);
}
