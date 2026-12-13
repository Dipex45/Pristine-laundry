import { DEFAULT_SERVICES } from './catalog';
import { estimate, PricingError, type PricingConfig } from './pricing';
import { amountPaid, amountRefunded, balanceDue, finalQuote, needsCustomerApproval, paymentStatusFor, refundable } from './payments';

const config: PricingConfig = { pickupFeeKobo: 50_000, deliveryFeeKobo: 50_000, express: { enabled: true, surcharge: null }, tax: { enabled: false, basisPoints: 0, label: 'VAT' } };
// Test prices only: Regular washing ₦1,000/kg, everything else unset.
const services = DEFAULT_SERVICES.map((s) => (s.id === 'svc_wash' ? { ...s, unitPriceKobo: 100_000 } : s));
const order = { fulfilment: 'pickup_delivery' as const, express: false };

describe('final quote', () => {
  it('uses the real weight and the same maths as the estimate', () => {
    const q = finalQuote([{ serviceId: 'svc_wash', quantity: 4.2 }], order, services, config);
    expect(q.subtotalKobo).toBe(420_000);
    expect(q.totalKobo).toBe(520_000);
  });

  it('lets staff price a service that has no list price, for this order only', () => {
    const q = finalQuote([{ serviceId: 'svc_wash', quantity: 2 }, { serviceId: 'svc_dryclean', quantity: 3, unitPriceKobo: 250_000 }], order, services, config);
    expect(q.itemChargesKobo).toBe(750_000);
  });

  it('refuses to quote a line without a price', () => {
    expect(() => finalQuote([{ serviceId: 'svc_dryclean', quantity: 1 }], order, services, config)).toThrow(PricingError);
  });

  it('refuses when a fee the order needs is not set', () => {
    expect(() => finalQuote([{ serviceId: 'svc_wash', quantity: 1 }], order, services, { ...config, deliveryFeeKobo: null })).toThrow(/Delivery fee/);
  });

  it('asks the customer only when the price changed or was never complete', () => {
    const booked = estimate({ lines: [{ serviceId: 'svc_wash', quantity: 4 }], ...order }, services, config);
    expect(needsCustomerApproval(booked, finalQuote([{ serviceId: 'svc_wash', quantity: 4 }], order, services, config))).toBe(false);
    expect(needsCustomerApproval(booked, finalQuote([{ serviceId: 'svc_wash', quantity: 5 }], order, services, config))).toBe(true);
    const unpriced = estimate({ lines: [{ serviceId: 'svc_dryclean', quantity: 1 }], ...order }, services, config);
    expect(needsCustomerApproval(unpriced, finalQuote([{ serviceId: 'svc_dryclean', quantity: 1, unitPriceKobo: 100 }], order, services, config))).toBe(true);
  });
});

describe('payment totals', () => {
  const ok = (amountKobo: number) => ({ status: 'succeeded' as const, amountKobo });
  it('counts only confirmed payments', () => {
    expect(amountPaid([ok(100), { status: 'pending', amountKobo: 900 }, { status: 'failed', amountKobo: 50 }])).toBe(100);
  });
  it('works out unpaid, part paid, paid and refunded', () => {
    expect(paymentStatusFor(1000, [])).toBe('unpaid');
    expect(paymentStatusFor(1000, [ok(400)])).toBe('partially_paid');
    expect(paymentStatusFor(1000, [ok(400), ok(600)])).toBe('paid');
    expect(paymentStatusFor(1000, [ok(1000)], [{ status: 'paid', amountKobo: 1000 }])).toBe('refunded');
    expect(paymentStatusFor(1000, [ok(1000)], [{ status: 'requested', amountKobo: 1000 }])).toBe('paid');
  });
  it('a part refund does not make the customer owe money again', () => {
    expect(paymentStatusFor(1000, [ok(1000)], [{ status: 'paid', amountKobo: 300 }])).toBe('paid');
    expect(balanceDue(1000, [ok(1000)])).toBe(0);
    expect(amountRefunded([{ status: 'paid', amountKobo: 300 }, { status: 'requested', amountKobo: 50 }])).toBe(300);
  });
  it('never shows a negative balance', () => {
    expect(balanceDue(1000, [ok(1500)])).toBe(0);
    expect(balanceDue(1000, [ok(300)])).toBe(700);
  });
  it('limits refunds to what is left on the payment', () => {
    expect(refundable(ok(1000), [{ status: 'paid', amountKobo: 300 }, { status: 'requested', amountKobo: 200 }, { status: 'rejected', amountKobo: 900 }])).toBe(500);
    expect(refundable({ status: 'pending', amountKobo: 1000 }, [])).toBe(0);
  });
});
