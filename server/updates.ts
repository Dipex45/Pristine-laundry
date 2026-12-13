/**
 * What happens around an order step:
 *  - the customer gets an update in their account (and by email when Resend is set up),
 *  - staff are told when something needs them,
 *  - pickup and delivery jobs are created when the order needs one.
 * Everything runs inside the same transaction as the step itself.
 */
import type { Prisma } from '@prisma/client';
import type { OrderStatus } from '../shared/orderStatus';
import { can, type Role } from '../shared/roles';
import { prisma } from './db/client';

type Tx = Prisma.TransactionClient;

function lagosToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
}

const naira = (k: number | null) => (k === null ? '' : `₦${(k / 100).toLocaleString('en-NG')}`);
const niceDate = (d: Date) => d.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export async function notify(tx: Tx, userId: string, title: string, body: string, link: string | null, orderId: string | null = null) {
  await tx.notification.create({ data: { userId, channel: 'in_app', title, body, link, orderId } });
}

/** Tell every active staff member who has a permission. */
export async function notifyStaff(tx: Tx, permission: Parameters<typeof can>[1], title: string, body: string, link: string) {
  const staff = await tx.user.findMany({ where: { active: true, roles: { some: { role: { notIn: ['customer', 'corporate_customer'] } } } }, include: { roles: true } });
  for (const u of staff) {
    if (can(u.roles.map((r) => r.role as Role), permission)) await notify(tx, u.id, title, body, link);
  }
}

export async function onStatusChange(tx: Tx, orderId: string, to: OrderStatus, note: string | null) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { slot: true } });
  const link = `/customer/orders/${o.id}`;
  const say = (title: string, body: string) => notify(tx, o.customerId, `${o.number}: ${title}`, body, link, o.id);
  const needsPickup = o.fulfilment !== 'dropoff';
  const delivers = o.fulfilment === 'pickup_delivery';

  switch (to) {
    case 'awaiting_handover':
      if (needsPickup && o.pickupDate) {
        // One pickup job per order, ready for staff to give to a rider.
        await tx.pickupSchedule.upsert({ where: { orderId }, create: { orderId, date: o.pickupDate, slotId: o.slotId }, update: {} });
        await say('Booking confirmed', `Our rider will come to pick up your clothes on ${niceDate(o.pickupDate)}${o.slot ? `, ${o.slot.label.toLowerCase()} (${o.slot.start} to ${o.slot.end})` : ''}.`);
      } else {
        await say('Booking confirmed', 'Please bring your clothes to our shop in Oja Ife and tell us your order number.');
      }
      break;
    case 'awaiting_admin_review':
      await say('We got your booking', 'We need to check a few things first. We will get back to you soon.');
      await notifyStaff(tx, 'bookings.approve', `New booking to check: ${o.number}`, o.approvalReasons.join(' '), '/admin/bookings');
      break;
    case 'rejected':
      await say('We could not accept your booking', note ?? 'Please contact us for help.');
      break;
    case 'received':
      await say('We have your clothes', 'Your clothes are at our shop. We will weigh them and tell you the final price.');
      break;
    case 'awaiting_customer_approval':
      await say('Please check the new price', `We weighed your clothes. The final price is ${naira(o.quotedTotalKobo)}. Please agree so we can start.`);
      break;
    case 'awaiting_payment':
      await say('Ready for payment', `Your final price is ${naira(o.quotedTotalKobo)}. You can pay now.`);
      break;
    case 'payment_failed':
      await say('Payment did not go through', 'No money was taken. Please try again.');
      break;
    case 'payment_confirmed':
      await say('Payment received', 'Thank you! We will start washing your clothes.');
      break;
    case 'processing':
      await say('Washing has started', 'Your clothes are being washed now.');
      break;
    case 'ready':
      if (delivers) {
        // Delivery job for today by default. Staff can change the day and give it to a rider.
        await tx.deliverySchedule.upsert({ where: { orderId }, create: { orderId, date: new Date(lagosToday() + 'T00:00:00Z') }, update: {} });
        await say('Your clothes are ready', 'We will deliver them to you soon.');
      } else {
        await say('Your clothes are ready', 'They are clean, ironed and packed.');
      }
      break;
    case 'awaiting_customer_collection':
      await say('Ready for pickup at the shop', 'Come to our shop in Oja Ife to collect your clothes. Bring your order number.');
      break;
    case 'out_for_delivery':
      await say('On the way to you', 'Our rider is bringing your clothes. You can see where they are on your order page.');
      break;
    case 'delivered':
      await say('Delivered', 'Thank you for using Pristine Laundry.');
      break;
    case 'collected':
      await say('Picked up', 'Thank you for using Pristine Laundry.');
      break;
    case 'cancelled':
      await say('Order cancelled', note ?? 'This order has been cancelled.');
      await tx.pickupSchedule.updateMany({ where: { orderId, status: { notIn: ['done'] } }, data: { status: 'cancelled' } });
      await tx.deliverySchedule.updateMany({ where: { orderId, status: { notIn: ['done'] } }, data: { status: 'cancelled' } });
      break;
    case 'refund_completed':
      await say('Refund done', 'We have sent your money back.');
      break;
    default:
      break;
  }
}

// ─── Email outbox ──────────────────────────────────────────────────────────
// Updates are saved first, then emailed by this small worker. If sending fails, it tries
// again later. Only switched on when RESEND_API_KEY is set.

export function emailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

async function sendOne(to: string, subject: string, text: string, link: string | null) {
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text: `${text}${link ? `\n\nSee it here: ${appUrl}${link}` : ''}\n\nPristine Laundry, Oja Ife, Ile-Ife` }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

export function startEmailOutbox() {
  if (!emailConfigured()) {
    console.log('[email] Not set up (RESEND_API_KEY / EMAIL_FROM). Updates show in the app only.');
    return;
  }
  const tick = async () => {
    // Customers only, last 24 hours, so turning email on later does not send old updates.
    const due = await prisma.notification.findMany({
      where: { emailedAt: null, createdAt: { gte: new Date(Date.now() - 86_400_000) }, user: { roles: { some: { role: { in: ['customer', 'corporate_customer'] } } } } },
      include: { user: { select: { email: true } } },
      take: 20,
      orderBy: { createdAt: 'asc' },
    });
    for (const n of due) {
      try {
        await sendOne(n.user.email, n.title, n.body, n.link);
        await prisma.notification.update({ where: { id: n.id }, data: { emailedAt: new Date() } });
      } catch (e) {
        console.error('[email]', (e as Error).message);
        break; // try again next tick
      }
    }
  };
  setInterval(() => void tick().catch((e) => console.error('[email]', e)), 30_000);
  console.log('[email] Sending customer updates by email');
}
