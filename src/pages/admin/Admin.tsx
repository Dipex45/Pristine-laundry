import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Check, Search, X } from 'lucide-react';
import type { Service } from '@shared/catalog';
import { PRICING_UNIT_LABEL } from '@shared/catalog';
import { formatNaira, koboToNairaString, nairaToKobo } from '@shared/money';
import { ORDER_STATUSES, STATUS_LABEL, TRANSITIONS, type OrderStatus } from '@shared/orderStatus';
import { can, ROLE_LABEL, type Role } from '@shared/roles';
import type { BusinessSettings } from '@shared/settings';
import { WEEKDAYS } from '@shared/settings';
import { PortalHeader } from '@/app/layouts/PortalLayout';
import { EmptyState, ModulePage, StatCard, StatusBadge, fmtDateTime, timeAgo } from '@/components/dashboard';
import { OrderHistory, OrderLines, OrderMeta } from '@/components/orders/OrderParts';
import { QuoteForm, StaffMoneyPanel } from '@/features/payments/AdminMoney';
import { RiderTracking } from '@/features/logistics/RiderTracking';
import { Notice, Spinner } from '@/components/ui';
import { OrderRow } from '@/pages/customer/Customer';
import { useAuth } from '@/app/providers/AuthProvider';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';
import type { OrderDTO } from '@/types/order';
import { cn } from '@/lib/cn';

interface Overview {
  totalOrders: number; activeOrders: number; awaitingReview: number; customers: number; todaysPickups: number;
  awaitingPayment: number; awaitingApproval: number; inQuality: number; pricesMissing: number; recent: OrderDTO[];
}

export function AdminDashboard() {
  usePageTitle('Admin dashboard');
  const { data, loading } = useApi<Overview>('/admin/overview');
  if (loading || !data) return <div className="h-96 animate-pulse rounded-3xl bg-white" />;
  return (
    <div>
      <PortalHeader title="Business overview" intro="Today at Pristine Laundry, Oja Ife." />
      {data.pricesMissing > 0 && (
        <Notice tone="warn" className="mb-6 flex flex-wrap items-center gap-3">
          <AlertTriangle className="size-5" />
          <span className="flex-1"><strong>{data.pricesMissing} services have no price yet.</strong> Customers see 'price on request' until you set them.</span>
          <Link to="/admin/pricing" className="btn btn-primary py-2">Set prices</Link>
        </Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total orders" value={data.totalOrders} />
        <StatCard label="Active orders" value={data.activeOrders} tone="orange" />
        <StatCard label="Customers" value={data.customers} tone="ink" />
        <StatCard label="Awaiting review" value={data.awaitingReview} tone={data.awaitingReview ? 'orange' : 'ink'} hint="Bookings needing a decision" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Today's pickups" value={data.todaysPickups} tone="ink" />
        <StatCard label="Pending quotations" value={data.awaitingApproval} tone="ink" />
        <StatCard label="Pending payments" value={data.awaitingPayment} tone="ink" />
        <StatCard label="In quality check" value={data.inQuality} tone="ink" />
      </div>
      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-xl font-bold">Recent orders</h2>
        <Link to="/admin/orders" className="text-sm font-semibold text-teal-700 hover:underline">All orders</Link>
      </div>
      <div className="mt-4">
        {data.recent.length ? <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">{data.recent.map((o) => <OrderRow key={o.id} o={o} to={`/admin/orders/${o.id}`} />)}</ul> : <EmptyState title="No orders yet" body="New bookings from the website will appear here." />}
      </div>
    </div>
  );
}

export function AdminBookings() {
  usePageTitle('Booking approvals');
  const { data, loading, reload } = useApi<OrderDTO[]>('/orders?status=awaiting_admin_review');
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function act(o: OrderDTO, kind: 'approve' | 'reject') {
    setBusy(o.id + kind);
    setErr(null);
    try {
      await api(`/admin/bookings/${o.id}/${kind}`, { body: kind === 'reject' ? { reason: reason[o.id] ?? '' } : {} });
      reload();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PortalHeader title="Booking approvals" intro="These bookings need your OK. Approve them, or reject and tell the customer why." />
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <div className="grid gap-4">
          {data.map((o) => (
            <div key={o.id} className="rounded-3xl bg-white p-6 ring-1 ring-line">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Link to={`/admin/orders/${o.id}`} className="font-mono text-sm font-bold text-teal-700 hover:underline">{o.number}</Link>
                  <div className="mt-1 font-display text-xl font-bold">{o.customer?.name} <span className="text-base font-normal text-ink-mute">· {timeAgo(o.createdAt)}</span></div>
                  <div className="text-ink-soft">{o.lines.map((l) => `${l.name} (${l.quantity}${l.method === 'per_kg' ? ' kg' : ''})`).join(', ')}</div>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <ul className="mt-4 grid gap-1">{o.approval.reasons.map((r) => <li key={r} className="flex gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-orange-500" />{r}</li>)}</ul>
              {o.address && <p className="mt-3 text-sm text-ink-soft">Pickup: {o.address.line}{o.pickup ? ` · ${o.pickup.date}` : ''}</p>}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button className="btn btn-primary py-2.5" disabled={!!busy} onClick={() => act(o, 'approve')}>{busy === o.id + 'approve' ? <Spinner /> : <Check className="size-4" />}Approve</button>
                <input className="field max-w-sm flex-1 py-2.5" placeholder="Reason for rejecting (sent to customer)" value={reason[o.id] ?? ''} onChange={(e) => setReason({ ...reason, [o.id]: e.target.value })} />
                <button className="btn btn-ghost py-2.5 text-red-700" disabled={!!busy || (reason[o.id] ?? '').trim().length < 3} onClick={() => act(o, 'reject')}><X className="size-4" />Reject</button>
              </div>
            </div>
          ))}
        </div>
      ) : <EmptyState title="Nothing waiting" body="No bookings need your OK. Normal bookings are accepted automatically." />}
    </div>
  );
}

export function AdminOrders() {
  usePageTitle('Orders');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const path = `/orders?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(status ? { status } : {}) })}`;
  const { data, loading } = useApi<OrderDTO[]>(path);
  return (
    <div>
      <PortalHeader title="Orders" intro="Find any order and move it to the next step." />
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative min-w-60 flex-1">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-mute" />
          <input className="field pl-10" placeholder="Order number or customer name" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
      {loading && !data ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">{data.map((o) => <OrderRow key={o.id} o={o} to={`/admin/orders/${o.id}`} />)}</ul>
      ) : <EmptyState title="No matching orders" body="Try a different search or status filter." />}
    </div>
  );
}

// These steps happen by themselves through the final price and payments.
const MONEY_STEPS: OrderStatus[] = ['awaiting_customer_approval', 'awaiting_payment', 'payment_failed', 'payment_confirmed', 'refund_pending', 'refund_completed'];
const WAITING_TEXT: Partial<Record<OrderStatus, string>> = {
  awaiting_customer_approval: 'Waiting for the customer to agree to the new price.',
  awaiting_payment: 'Waiting for payment. It moves on by itself when the order is fully paid.',
  payment_failed: 'The last payment failed. Waiting for the customer to pay again.',
};

export function AdminOrderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: o, setData, loading, error } = useApi<OrderDTO>(`/orders/${id}`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  usePageTitle(o ? `Order ${o.number}` : 'Order');
  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-white" />;
  if (error || !o) return <EmptyState title="Order not found" body={error ?? ''} action={{ to: '/admin/orders', label: 'Back to orders' }} />;

  const canMoney = can(user!.roles, 'payments.record');
  const canPrice = can(user!.roles, 'orders.edit_price');
  const next = TRANSITIONS[o.status].filter((s) => !MONEY_STEPS.includes(s));

  async function move(to: OrderStatus) {
    setBusy(to);
    setErr(null);
    try {
      setData(await api<OrderDTO>(`/admin/orders/${o!.id}/status`, { body: { to, note: note || undefined } }));
      setNote('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not update');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <Link to="/admin/orders" className="text-sm font-semibold text-teal-700 hover:underline">← Orders</Link>
      <div className="mt-3"><PortalHeader title={`Order ${o.number}`} intro={`${o.customer?.name ?? 'Customer'} · ${o.customer?.phone ?? ''} · placed ${fmtDateTime(o.createdAt)}`} actions={<StatusBadge status={o.status} />} /></div>
      <div className="mb-6 rounded-3xl bg-white p-6 ring-1 ring-line">
        <h2 className="font-display text-xl font-bold">Move to the next step</h2>
        {o.status === 'awaiting_admin_review' ? (
          <p className="mt-2 text-ink-soft">This booking is waiting for review. <Link to="/admin/bookings" className="font-semibold text-teal-700 underline">Approve or reject it here</Link>.</p>
        ) : next.length === 0 ? (
          <p className="mt-2 text-ink-soft">{o.status === 'inspection' ? 'Set the final price below to move on.' : WAITING_TEXT[o.status] ?? 'This order is closed. No further changes.'}</p>
        ) : (
          <>
            {WAITING_TEXT[o.status] && <p className="mt-2 text-ink-soft">{WAITING_TEXT[o.status]}</p>}
            <input className="field mt-4" placeholder="Note for the history (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            <div className="mt-4 flex flex-wrap gap-2">
              {next.map((s) => (
                <button key={s} className={cn('btn py-2.5', s === 'cancelled' ? 'btn-ghost text-red-700' : 'btn-primary')} disabled={!!busy} onClick={() => (s !== 'cancelled' || confirm('Cancel this order?')) && move(s)}>
                  {busy === s && <Spinner />}{STATUS_LABEL[s]}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-mute">Every change is saved with your name and the time.</p>
          </>
        )}
        {err && <Notice tone="error" className="mt-3">{err}</Notice>}
      </div>
      <div className="mb-6 empty:hidden"><RiderTracking orderId={o.id} status={o.status} /></div>
      {o.status === 'inspection' && (canPrice ? <div className="mb-6"><QuoteForm order={o} onChange={setData} /></div> : <Notice className="mb-6">A manager needs to set the final price for this order.</Notice>)}
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid content-start gap-6"><StaffMoneyPanel order={o} canRecord={canMoney} onChange={setData} /><OrderLines order={o} /><OrderMeta order={o} /></div>
        <OrderHistory order={o} />
      </div>
    </div>
  );
}

/** Pricing: the owner sets every price here. Nothing is invented in code. */
export function AdminPricing() {
  usePageTitle('Pricing');
  const { refresh } = useBusiness();
  const { data, setData, loading } = useApi<Service[]>('/admin/services');
  const { data: settings, setData: setSettings } = useApi<BusinessSettings>('/admin/settings');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [fees, setFees] = useState<{ pickup: string; delivery: string; expressType: 'percent' | 'fixed'; express: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.map((s) => [s.id, s.unitPriceKobo === null ? '' : koboToNairaString(s.unitPriceKobo)])));
  }, [data]);
  useEffect(() => {
    if (!settings) return;
    const p = settings.pricing;
    const sur = p.express.surcharge;
    setFees({
      pickup: p.pickupFeeKobo === null ? '' : koboToNairaString(p.pickupFeeKobo),
      delivery: p.deliveryFeeKobo === null ? '' : koboToNairaString(p.deliveryFeeKobo),
      expressType: sur?.type ?? 'percent',
      express: sur ? (sur.type === 'percent' ? String(sur.basisPoints / 100) : koboToNairaString(sur.amountKobo)) : '',
    });
  }, [settings]);

  async function saveService(s: Service) {
    const raw = draft[s.id]?.trim() ?? '';
    const kobo = raw === '' ? null : nairaToKobo(raw);
    if (raw !== '' && kobo === null) return setMsg({ tone: 'error', text: `Enter a valid amount for ${s.name}, e.g. 1500 or 1500.50` });
    try {
      const updated = await api<Service>(`/admin/services/${s.id}`, { method: 'PATCH', body: { unitPriceKobo: kobo } });
      setData((list) => list!.map((x) => (x.id === s.id ? updated : x)));
      setMsg({ tone: 'success', text: `${s.name} saved.` });
      refresh();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'Could not save' });
    }
  }

  async function saveFees() {
    if (!settings || !fees) return;
    const pickup = fees.pickup.trim() === '' ? null : nairaToKobo(fees.pickup);
    const delivery = fees.delivery.trim() === '' ? null : nairaToKobo(fees.delivery);
    let surcharge: BusinessSettings['pricing']['express']['surcharge'] = null;
    if (fees.express.trim() !== '') {
      if (fees.expressType === 'percent') {
        const pct = Number(fees.express);
        if (!Number.isFinite(pct) || pct < 0) return setMsg({ tone: 'error', text: 'Enter a valid express percentage' });
        surcharge = { type: 'percent', basisPoints: Math.round(pct * 100) };
      } else {
        const k = nairaToKobo(fees.express);
        if (k === null) return setMsg({ tone: 'error', text: 'Enter a valid express amount' });
        surcharge = { type: 'fixed', amountKobo: k };
      }
    }
    if ((fees.pickup.trim() && pickup === null) || (fees.delivery.trim() && delivery === null)) return setMsg({ tone: 'error', text: 'Enter valid fee amounts' });
    try {
      const s = await api<BusinessSettings>('/admin/settings', { method: 'PATCH', body: { pricing: { ...settings.pricing, pickupFeeKobo: pickup, deliveryFeeKobo: delivery, express: { ...settings.pricing.express, surcharge } } } });
      setSettings(s);
      setMsg({ tone: 'success', text: 'Fees saved.' });
      refresh();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'Could not save' });
    }
  }

  if (loading || !data) return <div className="h-96 animate-pulse rounded-3xl bg-white" />;
  return (
    <div>
      <PortalHeader title="Pricing" intro="Set your prices in naira. Leave a box empty to show 'price on request'. Old orders keep the price they were booked at." />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
        <table className="w-full text-[15px]">
          <thead className="bg-suds text-left font-mono text-[11px] uppercase tracking-wider text-ink-mute">
            <tr><th className="px-5 py-3">Service</th><th className="px-5 py-3">Charged</th><th className="px-5 py-3">Price (₦)</th><th className="px-5 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.map((s) => (
              <tr key={s.id}>
                <td className="px-5 py-3 font-semibold">{s.name}{!s.active && <span className="ml-2 text-xs text-ink-mute">(inactive)</span>}</td>
                <td className="px-5 py-3 text-ink-soft">{PRICING_UNIT_LABEL[s.pricingMethod].per}</td>
                <td className="px-5 py-3"><input className="field w-36 py-2" inputMode="decimal" placeholder="Not set" value={draft[s.id] ?? ''} onChange={(e) => setDraft({ ...draft, [s.id]: e.target.value })} aria-label={`${s.name} price in naira`} /></td>
                <td className="px-5 py-3 text-right"><button className="btn btn-ghost py-2" onClick={() => saveService(s)}>Save</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fees && (
        <div className="mt-6 rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">Fees & express</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label><span className="label">Pickup fee (₦)</span><input className="field" inputMode="decimal" placeholder="Not set" value={fees.pickup} onChange={(e) => setFees({ ...fees, pickup: e.target.value })} /></label>
            <label><span className="label">Delivery fee (₦)</span><input className="field" inputMode="decimal" placeholder="Not set" value={fees.delivery} onChange={(e) => setFees({ ...fees, delivery: e.target.value })} /></label>
            <div>
              <span className="label">Express surcharge</span>
              <div className="flex gap-2">
                <select className="field w-28" value={fees.expressType} onChange={(e) => setFees({ ...fees, expressType: e.target.value as 'percent' | 'fixed' })} aria-label="Express type"><option value="percent">%</option><option value="fixed">₦</option></select>
                <input className="field" inputMode="decimal" placeholder="Not set" value={fees.express} onChange={(e) => setFees({ ...fees, express: e.target.value })} aria-label="Express amount" />
              </div>
            </div>
          </div>
          <button className="btn btn-primary mt-5" onClick={saveFees}>Save fees</button>
        </div>
      )}
    </div>
  );
}

export function AdminServices() {
  usePageTitle('Services');
  const { refresh } = useBusiness();
  const { data, setData, loading } = useApi<Service[]>('/admin/services');
  const [err, setErr] = useState<string | null>(null);
  async function patch(s: Service, body: Partial<Service>) {
    setErr(null);
    try {
      const u = await api<Service>(`/admin/services/${s.id}`, { method: 'PATCH', body });
      setData((l) => l!.map((x) => (x.id === s.id ? u : x)));
      refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not save');
    }
  }
  if (loading || !data) return <div className="h-96 animate-pulse rounded-3xl bg-white" />;
  return (
    <div>
      <PortalHeader title="Service catalogue" intro="Turn services on or off, and set how long each one takes. Prices are on the Pricing page." actions={<Link to="/admin/pricing" className="btn btn-ghost">Go to pricing</Link>} />
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((s) => (
          <div key={s.id} className={cn('rounded-3xl bg-white p-5 ring-1', s.active ? 'ring-line' : 'opacity-70 ring-line')}>
            <div className="flex items-start justify-between gap-3">
              <div><div className="font-display text-lg font-bold">{s.name}</div><div className="text-sm text-ink-mute">{s.category} · {PRICING_UNIT_LABEL[s.pricingMethod].per} · {s.unitPriceKobo === null ? 'no price' : formatNaira(s.unitPriceKobo)}</div></div>
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[#1a6a64]" checked={s.active} onChange={(e) => patch(s, { active: e.target.checked })} />Active</label>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label><span className="label text-xs">Turnaround (hours)</span><input className="field py-2" type="number" min={1} placeholder="Not set" defaultValue={s.turnaroundHours ?? ''} onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== s.turnaroundHours) void patch(s, { turnaroundHours: v }); }} /></label>
              <label className="flex items-end gap-2 pb-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[#dd7d2a]" checked={s.expressAvailable} onChange={(e) => patch(s, { expressAvailable: e.target.checked })} />Express available</label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminSettings() {
  usePageTitle('Settings');
  const { refresh } = useBusiness();
  const { data, setData, loading } = useApi<BusinessSettings>('/admin/settings');
  const [s, setS] = useState<BusinessSettings | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [newArea, setNewArea] = useState('');
  useEffect(() => { if (data) setS(structuredClone(data)); }, [data]);
  if (loading || !s) return <div className="h-96 animate-pulse rounded-3xl bg-white" />;

  async function save() {
    try {
      const body = {
        phone: s!.phone || null, whatsapp: s!.whatsapp || null, email: s!.email || null, instagram: s!.instagram || null,
        acceptsCash: s!.acceptsCash, acceptsBankTransfer: s!.acceptsBankTransfer, acceptsOnline: s!.acceptsOnline,
        openingHours: s!.openingHours, areas: s!.areas, rules: s!.rules,
        bankTransfer: s!.bankTransfer && (s!.bankTransfer.bankName || s!.bankTransfer.accountName || s!.bankTransfer.accountNumber) ? s!.bankTransfer : null,
      };
      const r = await api<BusinessSettings>('/admin/settings', { method: 'PATCH', body });
      setData(r);
      setMsg({ tone: 'success', text: 'Settings saved.' });
      refresh();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'Could not save' });
    }
  }

  const field = (k: 'phone' | 'whatsapp' | 'email' | 'instagram', label: string, type = 'text') => (
    <label><span className="label">{label}</span><input className="field" type={type} placeholder="Not set" value={s[k] ?? ''} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></label>
  );
  const rules = s.rules;
  const setRule = <K extends keyof typeof rules>(k: K, v: (typeof rules)[K]) => setS({ ...s, rules: { ...rules, [k]: v } });
  const numOrNull = (v: string) => (v === '' ? null : Number(v));

  return (
    <div className="max-w-4xl">
      <PortalHeader title="Business settings" intro="Your phone number, opening hours, the areas you cover and booking rules. Changes show on the website straight away." actions={<button className="btn btn-primary" onClick={save}>Save changes</button>} />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      <div className="grid gap-6">
        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">Contact</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">{field('phone', 'Phone number', 'tel')}{field('whatsapp', 'WhatsApp number', 'tel')}{field('email', 'Email', 'email')}{field('instagram', 'Instagram handle')}</div>
        </section>
        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">Opening hours</h2>
          <div className="mt-4 grid gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const h = s.openingHours[d];
              return (
                <div key={d} className="flex flex-wrap items-center gap-3">
                  <span className="w-28 font-semibold">{WEEKDAYS[d]}</span>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#1a6a64]" checked={!!h} onChange={(e) => setS({ ...s, openingHours: { ...s.openingHours, [d]: e.target.checked ? { open: '08:00', close: '18:00' } : null } })} />Open</label>
                  {h && <>
                    <input type="time" className="field w-36 py-2" value={h.open} onChange={(e) => setS({ ...s, openingHours: { ...s.openingHours, [d]: { ...h, open: e.target.value } } })} aria-label={`${WEEKDAYS[d]} opening time`} />
                    <span>to</span>
                    <input type="time" className="field w-36 py-2" value={h.close} onChange={(e) => setS({ ...s, openingHours: { ...s.openingHours, [d]: { ...h, close: e.target.value } } })} aria-label={`${WEEKDAYS[d]} closing time`} />
                  </>}
                </div>
              );
            })}
          </div>
        </section>
        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">Service area</h2>
          <p className="mt-1 text-sm text-ink-soft">Customers choose one of these when booking a pickup. Bookings outside them follow the rule below.</p>
          <ul className="mt-4 grid gap-2">
            {s.areas.map((a, i) => (
              <li key={a.id} className="flex items-center gap-3">
                <input className="field flex-1 py-2" value={a.name} onChange={(e) => setS({ ...s, areas: s.areas.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label="Area name" />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#1a6a64]" checked={a.active} onChange={(e) => setS({ ...s, areas: s.areas.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)) })} />Active</label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <input className="field py-2" placeholder="Add an area, e.g. Mayfair" value={newArea} onChange={(e) => setNewArea(e.target.value)} />
            <button className="btn btn-ghost py-2" disabled={newArea.trim().length < 2} onClick={() => { setS({ ...s, areas: [...s.areas, { id: `area_${Date.now().toString(36)}`, name: newArea.trim(), active: true }] }); setNewArea(''); }}>Add</button>
          </div>
        </section>
        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">Booking approval rules</h2>
          <p className="mt-1 text-sm text-ink-soft">Bookings that pass every rule are accepted automatically. Anything else comes to you for review.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label><span className="label">Outside the service area</span><select className="field" value={rules.outsideArea} onChange={(e) => setRule('outsideArea', e.target.value as 'review' | 'reject')}><option value="review">Send for review</option><option value="reject">Reject automatically</option></select></label>
            <label><span className="label">Pickups per time slot</span><input className="field" type="number" min={1} placeholder="No limit" value={rules.slotCapacity ?? ''} onChange={(e) => setRule('slotCapacity', numOrNull(e.target.value))} /></label>
            <label><span className="label">Review orders above (kg)</span><input className="field" type="number" min={1} placeholder="No limit" value={rules.bulkWeightKg ?? ''} onChange={(e) => setRule('bulkWeightKg', numOrNull(e.target.value))} /></label>
            <label><span className="label">Review orders above (items)</span><input className="field" type="number" min={1} placeholder="No limit" value={rules.bulkItemCount ?? ''} onChange={(e) => setRule('bulkItemCount', numOrNull(e.target.value))} /></label>
            <label><span className="label">Days ahead customers can book</span><input className="field" type="number" min={1} max={365} value={rules.maxDaysAhead} onChange={(e) => setRule('maxDaysAhead', Number(e.target.value) || 1)} /></label>
          </div>
          <div className="mt-4 grid gap-2">
            {([['reviewCorporate', 'Review all corporate orders'], ['reviewSpecialGarments', 'Review orders with special garments'], ['reviewWhenPriceMissing', 'Review orders when a price is not set (custom quote)']] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-[#1a6a64]" checked={rules[k]} onChange={(e) => setRule(k, e.target.checked)} />{l}</label>
            ))}
          </div>
        </section>
        <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">Payment methods</h2>
          <div className="mt-4 grid gap-2">
            {([['acceptsOnline', 'Online (Paystack)'], ['acceptsBankTransfer', 'Bank transfer'], ['acceptsCash', 'Cash']] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-[#1a6a64]" checked={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} />{l}</label>
            ))}
          </div>
          <h3 className="mt-6 font-semibold">Bank account for transfers</h3>
          <p className="mt-1 text-sm text-ink-soft">Customers who choose bank transfer see this. Leave it empty and they will be asked to contact you.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            {([['bankName', 'Bank name'], ['accountName', 'Account name'], ['accountNumber', 'Account number (10 digits)']] as const).map(([k, l]) => (
              <label key={k}><span className="label">{l}</span><input className="field" inputMode={k === 'accountNumber' ? 'numeric' : undefined} maxLength={k === 'accountNumber' ? 10 : 100} placeholder="Not set" value={s.bankTransfer?.[k] ?? ''} onChange={(e) => setS({ ...s, bankTransfer: { bankName: '', accountName: '', accountNumber: '', ...s.bankTransfer, [k]: e.target.value } })} /></label>
            ))}
          </div>
        </section>
        <div><button className="btn btn-primary" onClick={save}>Save changes</button></div>
      </div>
    </div>
  );
}

export function AdminCustomers() {
  usePageTitle('Customers');
  const { data, loading } = useApi<{ id: string; name: string; email: string; phone: string | null; createdAt: string; orders: number }[]>('/admin/customers');
  return (
    <div>
      <PortalHeader title="Customers" intro="Everyone with a Pristine account." />
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-line">
          <table className="w-full min-w-[600px] text-[15px]">
            <thead className="bg-suds text-left font-mono text-[11px] uppercase tracking-wider text-ink-mute"><tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Phone</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Orders</th><th className="px-5 py-3">Joined</th></tr></thead>
            <tbody className="divide-y divide-line">{data.map((c) => <tr key={c.id}><td className="px-5 py-3 font-semibold">{c.name}</td><td className="px-5 py-3">{c.phone}</td><td className="px-5 py-3 text-ink-soft">{c.email}</td><td className="px-5 py-3">{c.orders}</td><td className="px-5 py-3 text-ink-soft">{timeAgo(c.createdAt)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <EmptyState title="No customers yet" body="Customers appear here as soon as they register." />}
    </div>
  );
}

export function AdminAuditLogs() {
  usePageTitle('Audit logs');
  const { data, loading } = useApi<{ id: string; at: string; userName: string; action: string; detail: string | null }[]>('/admin/audit-logs');
  return (
    <div>
      <PortalHeader title="Activity history" intro="A record of every important change: who did it and when. Nobody can edit it." />
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {data.map((a) => <li key={a.id} className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3.5 text-[15px]"><span className="w-36 text-ink-mute">{fmtDateTime(a.at)}</span><span className="w-32 font-semibold">{a.userName}</span><span className="w-36 font-mono text-xs leading-6 text-teal-700">{a.action}</span><span className="flex-1 text-ink-soft">{a.detail}</span></li>)}
        </ul>
      ) : <EmptyState title="No activity yet" body="Changes to prices, settings and orders will be logged here." />}
    </div>
  );
}

const M2 = 'Milestone 2 · Core operations', M3 = 'Milestone 3 · Transactions', M4 = 'Milestone 4 · Logistics', M5 = 'Milestone 5 · Growth';
export const AdminCorporate = () => <ModulePage title="Corporate accounts" milestone={M5} intro="Hotels, salons, restaurants and offices." bullets={['Company profiles with authorised users', 'Bulk booking across several addresses', 'Consolidated invoices and approved credit terms']} />;
export const AdminRiders = () => <ModulePage title="Riders" milestone={M4} intro="Rider accounts, assignments and live tracking." bullets={['Pickup and delivery riders and their active jobs', 'Live location during active jobs only', 'Job history and performance']} />;
// Staff accounts: see AdminStaff at the end of this file.
export const AdminSubscriptions = () => <ModulePage title="Subscriptions" milestone={M5} intro="Monthly laundry plans." bullets={['Create Basic, Standard, Premium and custom plans', 'Allowances, exclusions and priority service', 'Renewals and failed-payment handling']} />;
export const AdminLoyalty = () => <ModulePage title="Loyalty" milestone={M5} intro="Points rules and balances." bullets={['Points per naira on completed, paid orders', 'Redemption rules', 'Auditable point history per customer']} />;
export const AdminReferrals = () => <ModulePage title="Referrals" milestone={M5} intro="Referral rewards with fraud checks." bullets={['Referral codes per customer', 'Rewards released after a verified first order', 'Blocks self-referrals and duplicate accounts']} />;
export const AdminPromotions = () => <ModulePage title="Promotions" milestone={M5} intro="Promo codes and campaigns." bullets={['Percentage, fixed and first-order discounts', 'Minimum order, expiry and redemption limits', 'Service-specific and customer-specific offers']} />;
export const AdminReviews = () => <ModulePage title="Reviews" milestone={M5} intro="Verified customer feedback." bullets={['Ratings from completed orders only', 'Approve reviews to show on the website', 'Reply and follow up on complaints']} />;
export const AdminReports = () => <ModulePage title="Reports" milestone={M5} intro="Revenue and operations analytics." bullets={['Daily, weekly and monthly revenue', 'Popular services, new vs returning customers', 'Export to CSV or Excel']} />;
export const AdminBranches = () => <ModulePage title="Branches" milestone={M5} intro="Multi-branch ready from day one." bullets={['Oja Ife is your first branch', 'Branch-specific prices, services and staff', 'Branch-level reports with owner oversight']} />;
export const AdminContent = () => <ModulePage title="Website content" milestone={M2} intro="Edit the website without a developer." bullets={['Homepage banner and service descriptions', 'FAQs, testimonials and promotions', 'Terms and privacy policy']} />;

// ─── Staff accounts ────────────────────────────────────────────────────────

interface StaffRow { id: string; name: string; email: string; phone: string | null; roles: Role[]; active: boolean; title: string | null; createdAt: string }

const STAFF_ROLES: { role: Role; what: string }[] = [
  { role: 'branch_manager', what: 'Runs the shop: orders, bookings, customers' },
  { role: 'receptionist', what: 'Takes bookings and helps customers' },
  { role: 'laundry_operator', what: 'Washes, irons and updates order steps' },
  { role: 'pickup_rider', what: 'Picks up clothes from customers' },
  { role: 'delivery_rider', what: 'Delivers clothes to customers' },
  { role: 'accountant', what: 'Payments and money reports' },
];

export function AdminStaff() {
  usePageTitle('Staff');
  const { user } = useAuth();
  const { data, setData, loading } = useApi<StaffRow[]>('/admin/staff');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', role: 'receptionist' as Role, title: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const row = await api<StaffRow>('/admin/staff', { body: { ...f, phone: f.phone || null, title: f.title || null } });
      setData((l) => [...(l ?? []), row]);
      setMsg({ tone: 'success', text: `${row.name} can now sign in with ${row.email}. Give them the password you set.` });
      setF({ name: '', email: '', phone: '', password: '', role: 'receptionist', title: '' });
      setShowForm(false);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'We could not add this person.' });
    } finally {
      setBusy(false);
    }
  }

  async function update(s: StaffRow, body: { active?: boolean; role?: Role }) {
    if (body.active === false && !confirm(`Turn off ${s.name}'s account? They will be signed out straight away.`)) return;
    setMsg(null);
    try {
      const row = await api<StaffRow>(`/admin/staff/${s.id}`, { method: 'PATCH', body });
      setData((l) => l!.map((x) => (x.id === s.id ? { ...x, ...row } : x)));
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'We could not save this.' });
    }
  }

  return (
    <div>
      <PortalHeader title="Staff" intro="Add an account for each person you hire. Their role decides what they can see and do." actions={!showForm && <button className="btn btn-primary" onClick={() => setShowForm(true)}>Add staff</button>} />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      {showForm && (
        <form onSubmit={add} className="mb-6 rounded-3xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">New staff account</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label><span className="label">Full name</span><input className="field" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label><span className="label">Email (they sign in with this)</span><input className="field" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
            <label><span className="label">Phone <span className="font-normal text-ink-mute">(optional)</span></span><input className="field" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
            <label><span className="label">Password (at least 8 characters)</span><input className="field" type="text" required minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
          </div>
          <fieldset className="mt-5">
            <legend className="label">Role</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {STAFF_ROLES.map((r) => (
                <label key={r.role} className={cn('cursor-pointer rounded-2xl p-4 ring-1 transition', f.role === r.role ? 'bg-suds ring-2 ring-teal-500' : 'bg-white ring-line hover:ring-teal-200')}>
                  <input type="radio" name="role" className="sr-only" checked={f.role === r.role} onChange={() => setF({ ...f, role: r.role })} />
                  <div className="font-semibold">{ROLE_LABEL[r.role]}</div>
                  <div className="mt-0.5 text-sm text-ink-soft">{r.what}</div>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-5 flex gap-3">
            <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}Add account</button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </form>
      )}
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : (
        <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-line">
          <table className="w-full min-w-[640px] text-[15px]">
            <thead className="bg-suds text-left font-mono text-[11px] uppercase tracking-wider text-ink-mute"><tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Status</th><th className="px-5 py-3" /></tr></thead>
            <tbody className="divide-y divide-line">
              {(data ?? []).map((s) => {
                const isOwner = s.roles.includes('owner');
                return (
                  <tr key={s.id} className={cn(!s.active && 'opacity-60')}>
                    <td className="px-5 py-3"><div className="font-semibold">{s.name}{s.id === user?.id && <span className="ml-2 text-xs text-ink-mute">(you)</span>}</div><div className="text-sm text-ink-mute">{s.email}</div></td>
                    <td className="px-5 py-3">
                      {isOwner ? <span className="font-semibold">{ROLE_LABEL.owner}</span> : (
                        <select className="field w-auto py-2" value={s.roles[0]} onChange={(e) => update(s, { role: e.target.value as Role })} aria-label={`Role for ${s.name}`}>
                          {STAFF_ROLES.map((r) => <option key={r.role} value={r.role}>{ROLE_LABEL[r.role]}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="px-5 py-3"><span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', s.active ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-600')}>{s.active ? 'Active' : 'Turned off'}</span></td>
                    <td className="px-5 py-3 text-right">{!isOwner && <button className="btn btn-ghost py-2 text-red-700" onClick={() => update(s, { active: !s.active })}>{s.active ? 'Turn off' : 'Turn on'}</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export { AdminPayments, AdminRefunds, AdminExpenses } from './MoneyPages';
export { AdminPickups, AdminDeliveries, AdminCalendar } from './JobsPages';
