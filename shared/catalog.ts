import type { Kobo } from './money';

export type PricingMethod = 'per_kg' | 'per_garment' | 'per_item' | 'fixed';

/** Laundry care-label symbols used to illustrate each service. */
export type CareSymbol = 'wash' | 'iron' | 'dryclean' | 'tumble' | 'hang' | 'express' | 'bed' | 'home';

export interface Service {
  id: string;
  slug: string;
  name: string;
  category: string;
  summary: string;
  description: string;
  pricingMethod: PricingMethod;
  /** Unit price in kobo. null means the owner has not set a price yet. */
  unitPriceKobo: Kobo | null;
  /** Minimum quantity in the method's unit (kg, garments or items). null = no minimum. */
  minQuantity: number | null;
  /** Turnaround in hours. null = to be confirmed by the owner. */
  turnaroundHours: number | null;
  expressAvailable: boolean;
  active: boolean;
  symbols: CareSymbol[];
  examples: string[];
  sortOrder: number;
}

export const PRICING_UNIT_LABEL: Record<PricingMethod, { unit: string; per: string }> = {
  per_kg: { unit: 'kg', per: 'per kg' },
  per_garment: { unit: 'piece', per: 'per piece' },
  per_item: { unit: 'item', per: 'per item' },
  fixed: { unit: 'service', per: 'per service' },
};

export type ExpressSurcharge =
  | { type: 'percent'; basisPoints: number }
  | { type: 'fixed'; amountKobo: Kobo };

/**
 * The initial catalogue from the approved specification. Prices, minimums and turnaround
 * times are deliberately null: the owner sets them in the admin dashboard.
 */
export const DEFAULT_SERVICES: Service[] = [
  {
    id: 'svc_wash',
    slug: 'regular-washing',
    name: 'Regular washing',
    category: 'Everyday laundry',
    summary: 'We wash, dry and fold your everyday clothes.',
    description:
      'We sort your everyday clothes by colour and fabric, wash them, dry them and fold them neatly.',
    pricingMethod: 'per_kg',
    unitPriceKobo: null,
    minQuantity: null,
    turnaroundHours: null,
    expressAvailable: true,
    active: true,
    symbols: ['wash', 'tumble'],
    examples: ['T-shirts', 'Jeans', 'Gym wear', 'Underwear', 'Casual dresses'],
    sortOrder: 1,
  },
  {
    id: 'svc_wash_iron',
    slug: 'washing-and-ironing',
    name: 'Washing & ironing',
    category: 'Everyday laundry',
    summary: 'We wash, dry and iron your clothes. Ready to wear.',
    description:
      'Good for work, school and church clothes. We wash, dry and iron them, then fold or hang them.',
    pricingMethod: 'per_kg',
    unitPriceKobo: null,
    minQuantity: null,
    turnaroundHours: null,
    expressAvailable: true,
    active: true,
    symbols: ['wash', 'iron'],
    examples: ['Shirts', 'Trousers', 'Native wear', 'School uniforms', 'Skirts'],
    sortOrder: 2,
  },
  {
    id: 'svc_dryclean',
    slug: 'dry-cleaning',
    name: 'Dry cleaning',
    category: 'Special care',
    summary: 'Special cleaning for suits, lace and soft fabrics.',
    description:
      'For suits, agbada, lace, silk and clothes that say dry clean only. We check each one, remove stains and finish it by hand.',
    pricingMethod: 'per_garment',
    unitPriceKobo: null,
    minQuantity: null,
    turnaroundHours: null,
    expressAvailable: true,
    active: true,
    symbols: ['dryclean', 'hang'],
    examples: ['Suits', 'Agbada', 'Lace', 'Silk', 'Gowns', 'Coats'],
    sortOrder: 3,
  },
  {
    id: 'svc_iron',
    slug: 'ironing',
    name: 'Ironing only',
    category: 'Special care',
    summary: 'Your clothes are clean? We iron them for you.',
    description: 'Bring clothes that are already washed. We iron them and fold or hang them.',
    pricingMethod: 'per_garment',
    unitPriceKobo: null,
    minQuantity: null,
    turnaroundHours: null,
    expressAvailable: true,
    active: true,
    symbols: ['iron'],
    examples: ['Shirts', 'Trousers', 'Senator wear', 'Dresses'],
    sortOrder: 4,
  },
  {
    id: 'svc_bedding',
    slug: 'bedding',
    name: 'Bedding',
    category: 'Home',
    summary: 'Bedsheets, duvets and pillowcases.',
    description: 'We wash your bedsheets, duvets, duvet covers and pillowcases well and dry them properly.',
    pricingMethod: 'per_item',
    unitPriceKobo: null,
    minQuantity: null,
    turnaroundHours: null,
    expressAvailable: true,
    active: true,
    symbols: ['bed', 'wash'],
    examples: ['Bedsheets', 'Duvets', 'Duvet covers', 'Pillowcases', 'Blankets'],
    sortOrder: 5,
  },
  {
    id: 'svc_household',
    slug: 'household-laundry',
    name: 'Household laundry',
    category: 'Home',
    summary: 'Curtains, towels, rugs and other things at home.',
    description: 'Curtains, towels, table cloths and other home items. We charge per item or by weight, depending on what you bring.',
    pricingMethod: 'per_item',
    unitPriceKobo: null,
    minQuantity: null,
    turnaroundHours: null,
    expressAvailable: false,
    active: true,
    symbols: ['home', 'wash'],
    examples: ['Curtains', 'Towels', 'Table cloths', 'Blankets', 'Small rugs'],
    sortOrder: 6,
  },
];

export const DEFAULT_EXPRESS: { enabled: boolean; surcharge: ExpressSurcharge | null; label: string } = {
  enabled: true,
  surcharge: null,
  label: 'Express laundry',
};
