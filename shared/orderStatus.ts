/** The authoritative order state machine from the approved specification. */
export const ORDER_STATUSES = [
  'booking_submitted',
  'awaiting_admin_review',
  'rejected',
  'confirmed',
  'awaiting_handover',
  'received',
  'inspection',
  'awaiting_customer_approval',
  'quotation_declined',
  'awaiting_payment',
  'payment_failed',
  'payment_confirmed',
  'processing',
  'quality_inspection',
  'packaging',
  'ready',
  'out_for_delivery',
  'awaiting_customer_collection',
  'delivered',
  'collected',
  'completed',
  'cancelled',
  'refund_pending',
  'refund_completed',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  booking_submitted: 'Booking submitted',
  awaiting_admin_review: 'We are checking it',
  rejected: 'Rejected',
  confirmed: 'Confirmed',
  awaiting_handover: 'Waiting for pickup or drop off',
  received: 'Received at our shop',
  inspection: 'Weighing and checking',
  awaiting_customer_approval: 'Waiting for you to agree to the price',
  quotation_declined: 'Price not accepted',
  awaiting_payment: 'Waiting for payment',
  payment_failed: 'Payment failed',
  payment_confirmed: 'Paid',
  processing: 'Washing',
  quality_inspection: 'Final check',
  packaging: 'Packaging',
  ready: 'Ready',
  out_for_delivery: 'Out for delivery',
  awaiting_customer_collection: 'Ready for pickup at the shop',
  delivered: 'Delivered',
  collected: 'Picked up',
  completed: 'Completed',
  cancelled: 'Cancelled',
  refund_pending: 'Refund pending',
  refund_completed: 'Refund completed',
};

const PAID: OrderStatus[] = ['payment_confirmed', 'processing', 'quality_inspection', 'packaging', 'ready', 'out_for_delivery', 'awaiting_customer_collection', 'delivered', 'collected', 'completed'];

export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  booking_submitted: ['confirmed', 'awaiting_admin_review', 'rejected'],
  awaiting_admin_review: ['confirmed', 'rejected', 'cancelled'],
  rejected: [],
  confirmed: ['awaiting_handover', 'cancelled'],
  awaiting_handover: ['received', 'cancelled'],
  received: ['inspection', 'cancelled'],
  inspection: ['awaiting_customer_approval', 'awaiting_payment', 'payment_confirmed'],
  awaiting_customer_approval: ['awaiting_payment', 'quotation_declined'],
  quotation_declined: ['inspection', 'cancelled'],
  awaiting_payment: ['payment_confirmed', 'payment_failed', 'cancelled'],
  payment_failed: ['awaiting_payment', 'payment_confirmed', 'cancelled'],
  payment_confirmed: ['processing', 'refund_pending'],
  processing: ['quality_inspection', 'refund_pending'],
  quality_inspection: ['packaging', 'processing'],
  packaging: ['ready'],
  ready: ['out_for_delivery', 'awaiting_customer_collection'],
  out_for_delivery: ['delivered', 'ready'],
  awaiting_customer_collection: ['collected'],
  delivered: ['completed', 'refund_pending'],
  collected: ['completed', 'refund_pending'],
  completed: ['refund_pending'],
  cancelled: [],
  refund_pending: ['refund_completed'],
  refund_completed: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isPaidStatus(status: OrderStatus): boolean {
  return PAID.includes(status);
}

export function isTerminal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

/** Statuses customers can cancel from themselves; later ones need staff. */
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['booking_submitted', 'awaiting_admin_review', 'confirmed', 'awaiting_handover'];

export interface StatusChange {
  from: OrderStatus | null;
  to: OrderStatus;
  byUserId: string | null;
  byName: string;
  at: string;
  note: string | null;
}

export class TransitionError extends Error {}

/** Append-only: returns a new history array, never rewrites past entries. */
export function transition(
  current: OrderStatus,
  history: readonly StatusChange[],
  to: OrderStatus,
  actor: { id: string | null; name: string },
  note: string | null = null,
  at: Date = new Date(),
): StatusChange[] {
  if (!canTransition(current, to)) {
    throw new TransitionError(`An order that is "${STATUS_LABEL[current]}" cannot move to "${STATUS_LABEL[to]}"`);
  }
  return [...history, { from: current, to, byUserId: actor.id, byName: actor.name, at: at.toISOString(), note }];
}

/** The customer-facing wash cycle: six stages shown on the tracking dial. */
export const CYCLE_STAGES: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: 'booked', label: 'Booked', statuses: ['booking_submitted', 'awaiting_admin_review', 'confirmed'] },
  { key: 'collected', label: 'Picked up', statuses: ['awaiting_handover', 'received'] },
  { key: 'quoted', label: 'Weighed', statuses: ['inspection', 'awaiting_customer_approval', 'quotation_declined', 'awaiting_payment', 'payment_failed', 'payment_confirmed'] },
  { key: 'washing', label: 'Washing', statuses: ['processing', 'quality_inspection'] },
  { key: 'ready', label: 'Ironed & packed', statuses: ['packaging', 'ready', 'awaiting_customer_collection'] },
  { key: 'home', label: 'Back home', statuses: ['out_for_delivery', 'delivered', 'collected', 'completed'] },
];

export function cycleStageIndex(status: OrderStatus): number {
  return CYCLE_STAGES.findIndex((s) => s.statuses.includes(status));
}
