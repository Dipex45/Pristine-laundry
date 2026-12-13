import type { ExpressSurcharge, PricingMethod, Service } from './catalog';
import { mulRound, percentOf, type Kobo } from './money';

export interface EstimateLineInput {
  serviceId: string;
  /** kg for per_kg (up to 3 decimals), whole garments/items otherwise, 1 for fixed. */
  quantity: number;
}

export type Fulfilment = 'dropoff' | 'pickup_delivery' | 'pickup_only';

export interface Promotion {
  code: string;
  type: 'percent' | 'fixed';
  /** Basis points for percent, kobo for fixed. */
  value: number;
  minOrderKobo: Kobo | null;
  maxDiscountKobo: Kobo | null;
  eligibleServiceIds: string[] | null;
  active: boolean;
  expiresAt: string | null;
}

export interface PricingConfig {
  pickupFeeKobo: Kobo | null;
  deliveryFeeKobo: Kobo | null;
  express: { enabled: boolean; surcharge: ExpressSurcharge | null };
  /** Tax in basis points; disabled unless the owner turns it on. */
  tax: { enabled: boolean; basisPoints: number; label: string };
}

export interface EstimateInput {
  lines: EstimateLineInput[];
  fulfilment: Fulfilment;
  express: boolean;
  promotion?: Promotion | null;
  now?: Date;
}

export interface EstimateLine {
  serviceId: string;
  name: string;
  method: PricingMethod;
  quantity: number;
  unitPriceKobo: Kobo | null;
  totalKobo: Kobo | null;
}

export interface Estimate {
  lines: EstimateLine[];
  weightChargesKobo: Kobo;
  itemChargesKobo: Kobo;
  fixedChargesKobo: Kobo;
  subtotalKobo: Kobo;
  logisticsFeesKobo: Kobo;
  expressFeeKobo: Kobo;
  discountKobo: Kobo;
  taxKobo: Kobo;
  totalKobo: Kobo;
  /** Human-readable reasons the estimate is incomplete (e.g. a price the owner has not set). */
  pending: string[];
  /** True only when every component needed has a configured price. */
  complete: boolean;
  promotionApplied: string | null;
  promotionMessage: string | null;
}

export class PricingError extends Error {}

function lineTotal(service: Service, quantity: number): Kobo | null {
  if (service.unitPriceKobo === null) return null;
  switch (service.pricingMethod) {
    case 'per_kg': {
      const grams = Math.round(quantity * 1000);
      return mulRound(service.unitPriceKobo, grams, 1000);
    }
    case 'per_garment':
    case 'per_item':
      return mulRound(service.unitPriceKobo, quantity);
    case 'fixed':
      return service.unitPriceKobo;
  }
}

function validateQuantity(service: Service, quantity: number) {
  if (!Number.isFinite(quantity) || quantity <= 0) throw new PricingError(`Enter how much for ${service.name}`);
  if (service.pricingMethod === 'per_kg') {
    if (quantity > 1000) throw new PricingError(`${service.name}: that weight is too much`);
    if (Math.abs(Math.round(quantity * 1000) - quantity * 1000) > 1e-6) throw new PricingError(`${service.name}: please enter a simple number like 2.5`);
  } else {
    if (!Number.isInteger(quantity)) throw new PricingError(`${service.name}: please enter a whole number`);
    if (quantity > 10_000) throw new PricingError(`${service.name}: that number is too big`);
  }
}

/**
 * Subtotal = weight charges + item charges + fixed service charges
 * Total    = subtotal + pickup/delivery fees + express fee − discounts (+ tax when enabled)
 */
export function estimate(input: EstimateInput, services: Service[], config: PricingConfig): Estimate {
  if (input.lines.length === 0) throw new PricingError('Please choose at least one service');
  const byId = new Map(services.map((s) => [s.id, s]));
  const pending: string[] = [];
  const seen = new Set<string>();

  const lines: EstimateLine[] = input.lines.map((line) => {
    const service = byId.get(line.serviceId);
    if (!service || !service.active) throw new PricingError('One of the services you chose is not available');
    if (seen.has(service.id)) throw new PricingError(`${service.name} was added twice`);
    seen.add(service.id);
    validateQuantity(service, line.quantity);
    const total = lineTotal(service, line.quantity);
    if (total === null) pending.push(`${service.name}: price confirmed after we check your clothes`);
    return {
      serviceId: service.id,
      name: service.name,
      method: service.pricingMethod,
      quantity: line.quantity,
      unitPriceKobo: service.unitPriceKobo,
      totalKobo: total,
    };
  });

  let weight = 0, items = 0, fixed = 0;
  for (const l of lines) {
    if (l.totalKobo === null) continue;
    if (l.method === 'per_kg') weight += l.totalKobo;
    else if (l.method === 'fixed') fixed += l.totalKobo;
    else items += l.totalKobo;
  }
  const subtotal = weight + items + fixed;

  let logistics = 0;
  if (input.fulfilment !== 'dropoff') {
    if (config.pickupFeeKobo === null) pending.push('Pickup fee to be confirmed');
    else logistics += config.pickupFeeKobo;
  }
  if (input.fulfilment === 'pickup_delivery') {
    if (config.deliveryFeeKobo === null) pending.push('Delivery fee to be confirmed');
    else logistics += config.deliveryFeeKobo;
  }

  let expressFee = 0;
  if (input.express) {
    if (!config.express.enabled) throw new PricingError('Express is not available now');
    const notExpressable = lines.filter((l) => !byId.get(l.serviceId)!.expressAvailable);
    if (notExpressable.length) throw new PricingError(`Express is not available for ${notExpressable.map((l) => l.name).join(', ')}`);
    const s = config.express.surcharge;
    if (!s) pending.push('Express charge to be confirmed');
    else expressFee = s.type === 'percent' ? percentOf(subtotal, s.basisPoints) : s.amountKobo;
  }

  let discount = 0;
  let promotionApplied: string | null = null;
  let promotionMessage: string | null = null;
  const promo = input.promotion;
  if (promo) {
    const now = input.now ?? new Date();
    const eligibleBase = promo.eligibleServiceIds
      ? lines.filter((l) => promo.eligibleServiceIds!.includes(l.serviceId)).reduce((a, l) => a + (l.totalKobo ?? 0), 0)
      : subtotal;
    if (!promo.active) promotionMessage = 'This promo code is not working';
    else if (promo.expiresAt && new Date(promo.expiresAt) < now) promotionMessage = 'This promo code has expired';
    else if (promo.minOrderKobo !== null && subtotal < promo.minOrderKobo) promotionMessage = 'Your order is too small for this code';
    else if (eligibleBase === 0) promotionMessage = 'This code does not work for the services you chose';
    else {
      discount = promo.type === 'percent' ? percentOf(eligibleBase, promo.value) : promo.value;
      if (promo.maxDiscountKobo !== null) discount = Math.min(discount, promo.maxDiscountKobo);
      discount = Math.min(discount, subtotal);
      promotionApplied = promo.code;
    }
  }

  const beforeTax = subtotal + logistics + expressFee - discount;
  const tax = config.tax.enabled ? percentOf(beforeTax, config.tax.basisPoints) : 0;

  return {
    lines,
    weightChargesKobo: weight,
    itemChargesKobo: items,
    fixedChargesKobo: fixed,
    subtotalKobo: subtotal,
    logisticsFeesKobo: logistics,
    expressFeeKobo: expressFee,
    discountKobo: discount,
    taxKobo: tax,
    totalKobo: beforeTax + tax,
    pending,
    complete: pending.length === 0,
    promotionApplied,
    promotionMessage,
  };
}
