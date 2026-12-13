import type { OrderStatus, StatusChange } from '@shared/orderStatus';
import type { Estimate, Fulfilment } from '@shared/pricing';
import type { ApprovalDecision } from '@shared/approval';
import type { PricingMethod } from '@shared/catalog';

export interface OrderDTO {
  id: string;
  number: string;
  customerId: string;
  branchId: string;
  fulfilment: Fulfilment;
  lines: { serviceId: string; name: string; method: PricingMethod; quantity: number; unitPriceKobo: number | null }[];
  express: boolean;
  specialGarments: boolean;
  instructions: string | null;
  address: { line: string; landmark: string | null; areaId: string | null } | null;
  pickup: { date: string; slotId: string } | null;
  estimate: Estimate;
  approval: { decision: ApprovalDecision; reasons: string[] };
  status: OrderStatus;
  history: StatusChange[];
  paymentStatus: 'unpaid' | 'paid' | 'partially_paid' | 'refunded';
  createdAt: string;
  updatedAt: string;
  customer?: { id: string; name: string; phone: string | null; email: string } | null;
  quotedTotalKobo: number | null;
  paidKobo: number;
  refundedKobo: number;
  balanceKobo: number | null;
  payments: PaymentDTO[];
  quotation: QuotationDTO | null;
}

export type PaymentMethod = 'paystack' | 'bank_transfer' | 'cash';

export interface PaymentDTO {
  id: string;
  method: PaymentMethod;
  amountKobo: number;
  status: 'pending' | 'succeeded' | 'failed';
  reference: string;
  customerReference: string | null;
  note: string | null;
  createdAt: string;
  verifiedAt: string | null;
  refunds: { id: string; amountKobo: number; reason: string; status: 'requested' | 'approved' | 'rejected' | 'paid'; createdAt: string }[];
}

export interface QuotationDTO {
  id: string;
  status: 'draft' | 'sent' | 'approved' | 'declined';
  totalKobo: number;
  reason: string | null;
  createdAt: string;
  items: { serviceId: string; description: string; quantity: number; unitPriceKobo: number; totalKobo: number }[];
}

export interface PaymentOptions {
  online: boolean;
  onlineMode: 'test' | 'live' | null;
  bankTransfer: boolean;
  bankDetails: { bankName: string; accountName: string; accountNumber: string } | null;
  cash: boolean;
}

export const FULFIL_LABEL: Record<Fulfilment, string> = {
  pickup_delivery: 'Pickup & delivery',
  dropoff: 'Drop off at shop',
  pickup_only: 'Pickup only',
};
