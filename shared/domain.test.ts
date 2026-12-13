import { DEFAULT_SERVICES, type Service } from './catalog';
import { formatNaira, mulRound, nairaToKobo, percentOf } from './money';
import { estimate, PricingError, type PricingConfig } from './pricing';
import { DEFAULT_RULES, evaluateBooking, type ApprovalContext, type BookingForApproval } from './approval';
import { canTransition, transition, TransitionError, cycleStageIndex } from './orderStatus';
import { can } from './roles';

// Test prices only — the real catalogue ships with null prices for the owner to set.
const services: Service[] = DEFAULT_SERVICES.map((s) => ({ ...s, unitPriceKobo: 100_000 + s.sortOrder * 10_000 }));
const wash = services.find((s) => s.id === 'svc_wash')!; // 110,000 kobo / kg
const dry = services.find((s) => s.id === 'svc_dryclean')!; // 130,000 kobo / garment
const config: PricingConfig = {
  pickupFeeKobo: 50_000,
  deliveryFeeKobo: 50_000,
  express: { enabled: true, surcharge: { type: 'percent', basisPoints: 5000 } },
  tax: { enabled: false, basisPoints: 0, label: 'VAT' },
};

describe('money', () => {
  it('parses naira into integer kobo', () => {
    expect(nairaToKobo('1,500.5')).toBe(150_050);
    expect(nairaToKobo('₦2000')).toBe(200_000);
    expect(nairaToKobo('abc')).toBeNull();
    expect(nairaToKobo('1.234')).toBeNull();
  });
  it('rounds half up with integers only', () => {
    expect(mulRound(333, 1, 2)).toBe(167);
    expect(percentOf(10_001, 5000)).toBe(5001);
  });
  it('formats naira', () => {
    expect(formatNaira(1_500_000)).toBe('₦15,000');
    expect(formatNaira(null)).toBe('Not set');
  });
});

describe('pricing estimate', () => {
  it('adds weight, item, logistics and express charges', () => {
    const e = estimate(
      { lines: [{ serviceId: wash.id, quantity: 2.5 }, { serviceId: dry.id, quantity: 2 }], fulfilment: 'pickup_delivery', express: true },
      services,
      config,
    );
    expect(e.weightChargesKobo).toBe(275_000);
    expect(e.itemChargesKobo).toBe(260_000);
    expect(e.subtotalKobo).toBe(535_000);
    expect(e.logisticsFeesKobo).toBe(100_000);
    expect(e.expressFeeKobo).toBe(267_500);
    expect(e.totalKobo).toBe(902_500);
    expect(e.complete).toBe(true);
  });

  it('marks unset prices as pending instead of inventing them', () => {
    const e = estimate({ lines: [{ serviceId: 'svc_wash', quantity: 3 }], fulfilment: 'pickup_only', express: false }, DEFAULT_SERVICES, {
      ...config,
      pickupFeeKobo: null,
    });
    expect(e.complete).toBe(false);
    expect(e.totalKobo).toBe(0);
    expect(e.pending).toEqual(expect.arrayContaining(['Pickup fee to be confirmed']));
  });

  it('applies a capped percentage promotion and never discounts below zero', () => {
    const e = estimate(
      { lines: [{ serviceId: dry.id, quantity: 1 }], fulfilment: 'dropoff', express: false, promotion: { code: 'FIRST', type: 'percent', value: 2000, minOrderKobo: null, maxDiscountKobo: 20_000, eligibleServiceIds: null, active: true, expiresAt: null } },
      services,
      config,
    );
    expect(e.discountKobo).toBe(20_000);
    expect(e.totalKobo).toBe(110_000);
  });

  it('rejects an expired promotion with a message', () => {
    const e = estimate(
      { lines: [{ serviceId: dry.id, quantity: 1 }], fulfilment: 'dropoff', express: false, now: new Date('2027-01-02'), promotion: { code: 'OLD', type: 'fixed', value: 10_000, minOrderKobo: null, maxDiscountKobo: null, eligibleServiceIds: null, active: true, expiresAt: '2027-01-01' } },
      services,
      config,
    );
    expect(e.discountKobo).toBe(0);
    expect(e.promotionMessage).toMatch(/expired/);
  });

  it('validates quantities', () => {
    expect(() => estimate({ lines: [{ serviceId: dry.id, quantity: 1.5 }], fulfilment: 'dropoff', express: false }, services, config)).toThrow(PricingError);
    expect(() => estimate({ lines: [], fulfilment: 'dropoff', express: false }, services, config)).toThrow(PricingError);
  });

  it('applies tax only when enabled', () => {
    const e = estimate({ lines: [{ serviceId: dry.id, quantity: 1 }], fulfilment: 'dropoff', express: false }, services, { ...config, tax: { enabled: true, basisPoints: 750, label: 'VAT' } });
    expect(e.taxKobo).toBe(9_750);
  });
});

describe('booking approval', () => {
  const base: BookingForApproval = { fulfilment: 'pickup_delivery', lines: [{ serviceId: wash.id, quantity: 3 }], areaId: 'a1', date: '2027-01-05', slotId: 's1', specialGarments: false, corporate: false, priceComplete: true };
  const ctx: ApprovalContext = {
    services,
    areas: [{ id: 'a1', name: 'Oja Ife', active: true }],
    slots: [{ id: 's1', label: 'Morning', start: '08:00', end: '11:00' }, { id: 's2', label: 'Midday', start: '11:00', end: '14:00' }],
    rules: { ...DEFAULT_RULES, slotCapacity: 2 },
    openingHours: { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null },
    bookingsInSlot: 0,
    freeSlotsSameDay: [],
    today: '2027-01-04',
  };

  it('auto-accepts a normal booking in coverage', () => {
    expect(evaluateBooking(base, ctx).decision).toBe('auto_accepted');
  });
  it('sends out-of-area bookings to review by default and rejects when configured', () => {
    expect(evaluateBooking({ ...base, areaId: 'nowhere' }, ctx).decision).toBe('review');
    expect(evaluateBooking({ ...base, areaId: 'nowhere' }, { ...ctx, rules: { ...ctx.rules, outsideArea: 'reject' } }).decision).toBe('rejected');
  });
  it('offers alternative slots when the slot is full', () => {
    const r = evaluateBooking(base, { ...ctx, bookingsInSlot: 2, freeSlotsSameDay: [ctx.slots[1]] });
    expect(r.decision).toBe('review');
    expect(r.alternativeSlots.map((s) => s.id)).toEqual(['s2']);
  });
  it('rejects unsupported services and past dates', () => {
    expect(evaluateBooking({ ...base, lines: [{ serviceId: 'nope', quantity: 1 }] }, ctx).decision).toBe('rejected');
    expect(evaluateBooking({ ...base, date: '2027-01-01' }, ctx).decision).toBe('rejected');
  });
  it('reviews corporate and special-garment orders', () => {
    expect(evaluateBooking({ ...base, corporate: true }, ctx).decision).toBe('review');
    expect(evaluateBooking({ ...base, specialGarments: true }, ctx).decision).toBe('review');
  });
  it('does not need an address or slot for shop drop-off', () => {
    expect(evaluateBooking({ ...base, fulfilment: 'dropoff', areaId: null, date: null, slotId: null }, ctx).decision).toBe('auto_accepted');
  });
});

describe('order state machine', () => {
  it('allows only defined transitions and appends history', () => {
    const h1 = transition('booking_submitted', [], 'confirmed', { id: 'u1', name: 'System' }, null, new Date('2027-01-01T09:00:00Z'));
    expect(h1).toHaveLength(1);
    expect(h1[0]).toMatchObject({ from: 'booking_submitted', to: 'confirmed', byUserId: 'u1' });
    const h2 = transition('confirmed', h1, 'awaiting_handover', { id: 'u1', name: 'Owner' });
    expect(h2).toHaveLength(2);
    expect(h1).toHaveLength(1); // the original is never mutated
  });
  it('blocks invalid jumps and keeps cancelled orders out of completion', () => {
    expect(() => transition('confirmed', [], 'completed', { id: null, name: 'x' })).toThrow(TransitionError);
    expect(canTransition('cancelled', 'completed')).toBe(false);
    expect(canTransition('processing', 'refund_pending')).toBe(true);
  });
  it('maps statuses onto the six-stage cycle', () => {
    expect(cycleStageIndex('processing')).toBe(3);
    expect(cycleStageIndex('cancelled')).toBe(-1);
  });
});

describe('permissions', () => {
  it('enforces critical rules', () => {
    expect(can(['pickup_rider'], 'orders.edit_price')).toBe(false);
    expect(can(['laundry_operator'], 'payments.record')).toBe(false);
    expect(can(['receptionist'], 'reports.financial')).toBe(false);
    expect(can(['branch_manager'], 'refunds.approve')).toBe(false);
    expect(can(['owner'], 'refunds.approve')).toBe(true);
    expect(can(['customer'], 'orders.view_all')).toBe(false);
    expect(can(['pickup_rider'], 'logistics.manage')).toBe(false);
    expect(can(['pickup_rider'], 'logistics.assigned')).toBe(true);
    expect(can(['receptionist'], 'logistics.manage')).toBe(true);
  });
});
