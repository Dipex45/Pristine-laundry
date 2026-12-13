import type { ApprovalRules, OpeningHours, ServiceArea, TimeSlot } from './approval';
import { DEFAULT_RULES } from './approval';
import type { PricingConfig } from './pricing';

export interface Branch {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  active: boolean;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  /** Contact details stay null until the owner confirms them. */
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  bankTransfer: { bankName: string; accountName: string; accountNumber: string } | null;
  acceptsCash: boolean;
  acceptsBankTransfer: boolean;
  acceptsOnline: boolean;
  timezone: string;
  currency: 'NGN';
  branches: Branch[];
  areas: ServiceArea[];
  slots: TimeSlot[];
  openingHours: OpeningHours;
  pricing: PricingConfig;
  rules: ApprovalRules;
}

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'Pristine Laundry',
  tagline: 'Wash • Care • Freshness • Convenience',
  phone: null,
  whatsapp: null,
  email: null,
  instagram: null,
  bankTransfer: null,
  acceptsCash: true,
  acceptsBankTransfer: true,
  acceptsOnline: true,
  timezone: 'Africa/Lagos',
  currency: 'NGN',
  branches: [
    { id: 'br_oja_ife', name: 'Oja Ife', address: 'Oja Ife', city: 'Ile-Ife', state: 'Osun State', active: true },
  ],
  // Coverage boundaries are still to be defined by the owner. The shop's own area is listed
  // so the system works; the owner adds or removes areas in Admin → Settings.
  areas: [{ id: 'area_oja_ife', name: 'Oja Ife and surroundings', active: true }],
  slots: [
    { id: 'slot_morning', label: 'Morning', start: '08:00', end: '11:00' },
    { id: 'slot_midday', label: 'Midday', start: '11:00', end: '14:00' },
    { id: 'slot_afternoon', label: 'Afternoon', start: '14:00', end: '17:00' },
  ],
  // Opening hours are not confirmed yet: every day is null until the owner sets them.
  openingHours: { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null },
  pricing: {
    pickupFeeKobo: null,
    deliveryFeeKobo: null,
    express: { enabled: true, surcharge: null },
    tax: { enabled: false, basisPoints: 0, label: 'VAT' },
  },
  rules: DEFAULT_RULES,
};

export type PublicSettings = Omit<BusinessSettings, 'rules'>;

export function toPublicSettings(s: BusinessSettings): PublicSettings {
  const { rules: _rules, ...rest } = s;
  return rest;
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
