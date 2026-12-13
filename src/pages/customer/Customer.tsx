import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { CUSTOMER_CANCELLABLE, STATUS_LABEL } from '@shared/orderStatus';
import { formatNaira } from '@shared/money';
import { PortalHeader } from '@/app/layouts/PortalLayout';
import { CycleRing, CycleSteps, EmptyState, ModulePage, StatCard, StatusBadge, timeAgo } from '@/components/dashboard';
import { OrderHistory, OrderLines, OrderMeta } from '@/components/orders/OrderParts';
import { BookingWizard } from '@/features/bookings/BookingWizard';
import { Notice } from '@/components/ui';
import { useAuth } from '@/app/providers/AuthProvider';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';
import type { OrderDTO, PaymentDTO } from '@/types/order';
import { PaymentStatusChip } from '@/components/orders/Money';
import { METHOD_LABEL } from '@shared/payments';
import { OrderPayments, PayPanel, QuoteDecision, usePaystackReturn } from '@/features/payments/CustomerMoney';
import { RiderTracking } from '@/features/logistics/RiderTracking';
import { useCallback } from 'react';
import { FULFIL_LABEL } from '@/types/order';

const CLOSED = ['completed', 'cancelled', 'rejected', 'refund_completed'];

export function CustomerDashboard() {
  usePageTitle('My dashboard');
  const { user } = useAuth();
  const { data: orders, loading } = useApi<OrderDTO[]>('/orders');
  const list = orders ?? [];
  const active = list.filter((o) => !CLOSED.includes(o.status));
  const current = active[0];
  return (
    <div>
      <PortalHeader title={`Hello, ${user!.name.split(' ')[0]}`} intro="Here is where your laundry is right now." actions={<Link to="/customer/bookings/new" className="btn btn-primary">Book a laundry service</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total orders" value={list.length} />
        <StatCard label="Active" value={active.length} tone="orange" />
        <StatCard label="Completed" value={list.filter((o) => o.status === 'completed').length} tone="ink" />
        <StatCard label="Awaiting payment" value={list.filter((o) => o.status === 'awaiting_payment').length} tone="ink" />
      </div>
      {loading ? (
        <div className="mt-8 h-64 animate-pulse rounded-[32px] bg-white" />
      ) : current ? (
        <Link to={`/customer/orders/${current.id}`} className="mt-8 grid items-center gap-8 rounded-[32px] bg-white p-6 ring-1 ring-line transition hover:ring-teal-300 sm:p-8 md:grid-cols-[auto_1fr]">
          <CycleRing status={current.status} size={200} />
          <div>
            <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink-mute">Current order · {current.number}</div>
            <div className="mt-2 font-display text-3xl font-extrabold">{STATUS_LABEL[current.status]}</div>
            <div className="mt-1 text-ink-soft">{current.lines.map((l) => l.name).join(', ')} · {FULFIL_LABEL[current.fulfilment]}</div>
            <div className="mt-5"><CycleSteps status={current.status} /></div>
            <span className="mt-5 inline-flex items-center gap-1 font-semibold text-teal-700">See details <ArrowRight className="size-4" /></span>
          </div>
        </Link>
      ) : (
        <div className="mt-8"><EmptyState title="No active orders" body="Book a service and you can follow it here." action={{ to: '/customer/bookings/new', label: 'Book a laundry service' }} /></div>
      )}
    </div>
  );
}

export function CustomerNewBooking() {
  usePageTitle('New booking');
  return (
    <div>
      <PortalHeader title="New booking" intro="Three quick steps. You will see the price before you book." />
      <BookingWizard inPortal />
    </div>
  );
}

export function OrderRow({ o, to }: { o: OrderDTO; to: string }) {
  return (
    <li>
      <Link to={to} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 transition hover:bg-suds">
        <span className="w-32 font-mono text-sm font-bold">{o.number}</span>
        <span className="min-w-40 flex-1 text-[15px]">{o.lines.map((l) => l.name).join(', ')}{o.customer && <span className="block text-sm text-ink-mute">{o.customer.name}</span>}</span>
        <span className="w-28 text-sm text-ink-mute">{timeAgo(o.createdAt)}</span>
        <span className="w-28 text-right font-semibold">{o.estimate.complete || o.estimate.totalKobo > 0 ? formatNaira(o.estimate.totalKobo) : 'TBC'}</span>
        <span className="w-44 text-right"><StatusBadge status={o.status} /></span>
        <ChevronRight className="size-4 text-ink-mute" />
      </Link>
    </li>
  );
}

export function CustomerOrders() {
  usePageTitle('My orders');
  const { data, loading, error } = useApi<OrderDTO[]>('/orders');
  return (
    <div>
      <PortalHeader title="My orders" intro="Every order you have placed, newest first." />
      {error && <Notice tone="error">{error}</Notice>}
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">{data.map((o) => <OrderRow key={o.id} o={o} to={`/customer/orders/${o.id}`} />)}</ul>
      ) : (
        <EmptyState title="No orders yet" body="When you book, your orders will show here." action={{ to: '/customer/bookings/new', label: 'Book a laundry service' }} />
      )}
    </div>
  );
}

export function CustomerOrderDetail() {
  const { id } = useParams();
  const { data: o, setData, loading, error, reload } = useApi<OrderDTO>(`/orders/${id}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const update = useCallback((next: OrderDTO) => setData(next), [setData]);
  const payState = usePaystackReturn(update);
  usePageTitle(o ? `Order ${o.number}` : 'Order');
  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-white" />;
  if (error || !o) return <EmptyState title="Order not found" body={error ?? 'We could not find this order.'} action={{ to: '/customer/orders', label: 'Back to my orders' }} />;

  async function cancel() {
    if (!confirm('Cancel this booking? You cannot undo this.')) return;
    setBusy(true);
    setErr(null);
    try {
      setData(await api<OrderDTO>(`/orders/${o!.id}/cancel`, { method: 'POST' }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'We could not cancel it. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Link to="/customer/orders" className="text-sm font-semibold text-teal-700 hover:underline">← My orders</Link>
      <div className="mt-3"><PortalHeader title={`Order ${o.number}`} intro={`Placed ${timeAgo(o.createdAt)}`} actions={<StatusBadge status={o.status} />} /></div>
      <div className="grid items-center gap-8 rounded-[32px] bg-white p-6 ring-1 ring-line sm:p-8 md:grid-cols-[auto_1fr]">
        <CycleRing status={o.status} size={220} />
        <div>
          <div className="font-display text-3xl font-extrabold">{STATUS_LABEL[o.status]}</div>
          {o.status === 'awaiting_admin_review' && <p className="mt-2 text-ink-soft">Our team is checking: {o.approval.reasons.join(' ')}</p>}
          {o.status === 'rejected' && <p className="mt-2 text-ink-soft">{o.history[o.history.length - 1].note}</p>}
          {o.status === 'awaiting_handover' && <p className="mt-2 text-ink-soft">{o.fulfilment === 'dropoff' ? 'Bring your clothes to the shop and tell us your order number.' : 'Our rider will come at the time you chose.'}</p>}
          <div className="mt-5"><CycleSteps status={o.status} /></div>
          {CUSTOMER_CANCELLABLE.includes(o.status) && <button className="btn btn-ghost mt-5 text-red-700" onClick={cancel} disabled={busy}>Cancel booking</button>}
          {err && <Notice tone="error" className="mt-3">{err}</Notice>}
        </div>
      </div>
      {payState === 'checking' && <Notice className="mt-6">Checking your payment with Paystack...</Notice>}
      {payState === 'paid' && <Notice tone="success" className="mt-6">Payment received. Thank you! Your receipt is below.</Notice>}
      {payState === 'failed' && <Notice tone="error" className="mt-6">Your payment did not go through. No money was taken. Please try again.</Notice>}
      {payState === 'pending' && <Notice tone="warn" className="mt-6">We have not received confirmation from Paystack yet. If money left your account, it will show here soon.</Notice>}
      <div className="mt-6 grid gap-6">
        <RiderTracking orderId={o.id} status={o.status} onArrived={reload} />
        <QuoteDecision order={o} onChange={update} />
        <PayPanel order={o} onChange={update} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid content-start gap-6"><OrderPayments order={o} /><OrderLines order={o} /><OrderMeta order={o} /></div>
        <OrderHistory order={o} />
      </div>
    </div>
  );
}

export function CustomerProfile() {
  usePageTitle('Profile');
  const { user } = useAuth();
  return (
    <div>
      <PortalHeader title="Profile" intro="Your account details." />
      <div className="max-w-xl rounded-3xl bg-white p-6 ring-1 ring-line">
        <dl className="grid gap-4">
          {[['Name', user!.name], ['Email', user!.email], ['Phone', user!.phone ?? 'Not added'], ['Member since', new Date(user!.createdAt).toLocaleDateString('en-NG', { dateStyle: 'long' })]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line pb-3 last:border-0 last:pb-0"><dt className="text-ink-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>
          ))}
        </dl>
        <p className="mt-5 text-sm text-ink-mute">You will soon be able to change your details and password here.</p>
      </div>
    </div>
  );
}

export function CustomerPayments() {
  usePageTitle('Payments');
  const { data, loading } = useApi<{ id: string; method: PaymentDTO['method']; amountKobo: number; status: PaymentDTO['status']; reference: string; createdAt: string; order: { id: string; number: string } }[]>('/payments');
  return (
    <div>
      <PortalHeader title="Payments" intro="Every payment you have made, with receipts." />
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
              <span className="w-32 font-mono text-sm font-bold"><Link to={`/customer/orders/${p.order.id}`} className="hover:underline">{p.order.number}</Link></span>
              <span className="flex-1">{METHOD_LABEL[p.method]}<span className="block text-sm text-ink-mute">{timeAgo(p.createdAt)}</span></span>
              <span className="w-28 text-right font-semibold">{formatNaira(p.amountKobo)}</span>
              <PaymentStatusChip status={p.status} />
              {p.status === 'succeeded' ? <Link to={`/receipt/${p.id}`} className="btn btn-ghost py-2 text-sm">Receipt</Link> : <span className="w-[92px]" />}
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No payments yet" body="When you pay for an order, it will show here with a receipt." />}
    </div>
  );
}
export const CustomerSubscriptions = () => <ModulePage title="Monthly plans" milestone="Milestone 5" intro="Pay once a month for your laundry." bullets={['Choose a monthly plan', 'See how much you have left this month', 'Renew and pay in one place']} />;
export const CustomerLoyalty = () => <ModulePage title="Rewards" milestone="Milestone 5" intro="Earn points when you use us." bullets={['Get points after each paid order', 'Use your points to pay less next time', 'See all the points you have earned and used']} />;
export const CustomerReferrals = () => <ModulePage title="Refer a friend" milestone="Milestone 5" intro="Share your code. Get a reward when your friend uses us." bullets={['Your own code and link to share', 'You get your reward after your friend pays for their first order', 'One reward per friend']} />;
export const CustomerSupport = () => <ModulePage title="Help" milestone="Milestone 4" intro="Make a complaint or ask a question." bullets={['Tell us about a problem with an order', 'Add photos', 'See our replies here']} />;

export { CustomerAddresses, CustomerNotifications } from './Extras';
