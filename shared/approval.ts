import type { Service } from './catalog';
import type { EstimateLineInput, Fulfilment } from './pricing';

export type ApprovalDecision = 'auto_accepted' | 'review' | 'rejected';

export interface ServiceArea {
  id: string;
  name: string;
  active: boolean;
}

export interface TimeSlot {
  id: string;
  label: string;
  start: string; // "08:00"
  end: string; // "10:00"
}

export interface ApprovalRules {
  /** What to do when a pickup address is outside every active service area. */
  outsideArea: 'review' | 'reject';
  /** Bookings per slot per day before the slot counts as full. null = unlimited. */
  slotCapacity: number | null;
  /** Weight in kg above which a booking needs review. null = no limit. */
  bulkWeightKg: number | null;
  /** Garments/items above which a booking needs review. null = no limit. */
  bulkItemCount: number | null;
  /** Corporate bookings always go to review when true. */
  reviewCorporate: boolean;
  /** Bookings with garments flagged as unusual/special go to review when true. */
  reviewSpecialGarments: boolean;
  /** Days ahead customers may book. */
  maxDaysAhead: number;
  /** Bookings without a confirmed price for every component go to review (custom quotation). */
  reviewWhenPriceMissing: boolean;
}

export const DEFAULT_RULES: ApprovalRules = {
  outsideArea: 'review',
  slotCapacity: null,
  bulkWeightKg: null,
  bulkItemCount: null,
  reviewCorporate: true,
  reviewSpecialGarments: true,
  maxDaysAhead: 30,
  reviewWhenPriceMissing: false,
};

/** Opening hours per weekday (0 = Sunday). null = closed / not yet set. */
export type OpeningHours = Record<number, { open: string; close: string } | null>;

export interface BookingForApproval {
  fulfilment: Fulfilment;
  lines: EstimateLineInput[];
  areaId: string | null;
  date: string | null; // YYYY-MM-DD, required for pickups
  slotId: string | null;
  specialGarments: boolean;
  corporate: boolean;
  priceComplete: boolean;
}

export interface ApprovalContext {
  services: Service[];
  areas: ServiceArea[];
  slots: TimeSlot[];
  rules: ApprovalRules;
  openingHours: OpeningHours;
  /** Number of already-confirmed bookings for the same date + slot. */
  bookingsInSlot: number;
  /** Free slots on the same date, offered when the chosen one is full. */
  freeSlotsSameDay: TimeSlot[];
  today: string; // YYYY-MM-DD in the business time zone
}

export interface ApprovalResult {
  decision: ApprovalDecision;
  reasons: string[];
  alternativeSlots: TimeSlot[];
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

export function evaluateBooking(booking: BookingForApproval, ctx: ApprovalContext): ApprovalResult {
  const reject: string[] = [];
  const review: string[] = [];
  let alternativeSlots: TimeSlot[] = [];
  const byId = new Map(ctx.services.map((s) => [s.id, s]));

  // Unsupported services are a hard stop.
  for (const line of booking.lines) {
    const s = byId.get(line.serviceId);
    if (!s || !s.active) reject.push('One of the services you chose is not available now. Please choose another one.');
  }
  if (booking.lines.length === 0) reject.push('You did not choose any service.');

  const needsPickup = booking.fulfilment !== 'dropoff';
  if (needsPickup) {
    const area = ctx.areas.find((a) => a.id === booking.areaId && a.active);
    if (!area) {
      const msg = 'Your address is outside the area we cover for now.';
      if (ctx.rules.outsideArea === 'reject') reject.push(msg + ' You can bring your clothes to the shop instead.');
      else review.push(msg);
    }
    if (!booking.date || !booking.slotId) {
      review.push('You did not choose a pickup date or time.');
    } else {
      const ahead = daysBetween(ctx.today, booking.date);
      const slot = ctx.slots.find((s) => s.id === booking.slotId);
      if (ahead < 0) reject.push('The pickup date has already passed.');
      else if (ahead > ctx.rules.maxDaysAhead) reject.push(`You can only book pickup up to ${ctx.rules.maxDaysAhead} days from today.`);
      if (!slot) review.push('The pickup time you chose is not available.');
      const weekday = new Date(booking.date + 'T12:00:00Z').getUTCDay();
      const hours = ctx.openingHours[weekday];
      if (hours === null && Object.values(ctx.openingHours).some((h) => h !== null)) {
        review.push('We are closed on the day you chose.');
      }
      if (slot && ctx.rules.slotCapacity !== null && ctx.bookingsInSlot >= ctx.rules.slotCapacity) {
        review.push('The pickup time you chose is full.');
        alternativeSlots = ctx.freeSlotsSameDay;
      }
    }
  }

  // Bulk / unusual orders.
  let kg = 0, count = 0;
  for (const line of booking.lines) {
    const s = byId.get(line.serviceId);
    if (!s) continue;
    if (s.pricingMethod === 'per_kg') kg += line.quantity;
    else if (s.pricingMethod !== 'fixed') count += line.quantity;
  }
  if (ctx.rules.bulkWeightKg !== null && kg > ctx.rules.bulkWeightKg) review.push('This is a big order (by weight).');
  if (ctx.rules.bulkItemCount !== null && count > ctx.rules.bulkItemCount) review.push('This is a big order (many items).');
  if (booking.corporate && ctx.rules.reviewCorporate) review.push('This is a business order.');
  if (booking.specialGarments && ctx.rules.reviewSpecialGarments) review.push('It has special clothes that need extra care.');
  if (!booking.priceComplete && ctx.rules.reviewWhenPriceMissing) review.push('We need to work out the price for this order.');

  if (reject.length) return { decision: 'rejected', reasons: [...new Set(reject)], alternativeSlots: [] };
  if (review.length) return { decision: 'review', reasons: [...new Set(review)], alternativeSlots };
  return { decision: 'auto_accepted', reasons: [], alternativeSlots: [] };
}
