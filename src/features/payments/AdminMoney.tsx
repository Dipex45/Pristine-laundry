import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PRICING_UNIT_LABEL } from '@shared/catalog';
import { formatNaira, koboToNairaString, nairaToKobo } from '@shared/money';
import { finalQuote, needsCustomerApproval } from '@shared/payments';
import { PricingError } from '@shared/pricing';
import type { OrderDTO } from '@/types/order';
import { MoneySummary, PaymentsList, QuoteBreakdown } from '@/components/orders/Money';
import { Notice, Spinner } from '@/components/ui';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { api, ApiError } from '@/services/api';

interface Line { serviceId: string; quantity: string; price: string }

/**
 * At "Weighing and checking": enter the real weight and counts. If the price is the same as
 * the booking, the order goes straight to payment. If not, the customer is asked to agree.
 */
export function QuoteForm({ order, onChange }: { order: OrderDTO; onChange: (o: OrderDTO) => void }) {
  const { services, settings } = useBusiness();
  const [lines, setLines] = useState<Line[]>(() =>
    order.lines.map((l) => {
      const s = services.find((x) => x.id === l.serviceId);
      return { serviceId: l.serviceId, quantity: String(l.quantity), price: s?.unitPriceKobo === null || s?.unitPriceKobo === undefined ? '' : koboToNairaString(s.unitPriceKobo) };
    }),
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const preview = useMemo(() => {
    try {
      const input = lines.map((l) => ({ serviceId: l.serviceId, quantity: Number(l.quantity), unitPriceKobo: l.price.trim() === '' ? null : nairaToKobo(l.price) }));
      if (input.some((l) => l.unitPriceKobo === undefined || (l.unitPriceKobo === null && lines.find((x) => x.serviceId === l.serviceId)!.price.trim() !== ''))) return { error: 'Check the prices you entered.' };
      const q = finalQuote(input, { fulfilment: order.fulfilment, express: order.express }, services, settings.pricing);
      return { q, ask: needsCustomerApproval(order.estimate, q) };
    } catch (e) {
      return { error: e instanceof PricingError ? e.message : 'Check what you entered.' };
    }
  }, [lines, order, services, settings.pricing]);

  const unused = services.filter((s) => !lines.some((l) => l.serviceId === s.id));

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!('q' in preview)) return;
    setBusy(true);
    setErr(null);
    try {
      const body = { lines: lines.map((l) => ({ serviceId: l.serviceId, quantity: Number(l.quantity), unitPriceKobo: l.price.trim() === '' ? null : nairaToKobo(l.price) })), reason: reason || null };
      onChange(await api<OrderDTO>(`/admin/orders/${order.id}/quotation`, { body }));
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : 'Could not save the price.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className="rounded-3xl bg-white p-6 ring-2 ring-orange-300">
      <h2 className="font-display text-xl font-bold">Set the final price</h2>
      <p className="mt-1 text-sm text-ink-soft">Enter the real weight or count. The price box is filled from your price list. Change it only for this order if you need to.</p>
      <div className="mt-4 grid gap-3">
        {lines.map((l, i) => {
          const s = services.find((x) => x.id === l.serviceId);
          if (!s) return null;
          const unit = PRICING_UNIT_LABEL[s.pricingMethod];
          return (
            <div key={l.serviceId} className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-2xl bg-suds p-3 sm:grid-cols-[1.3fr_120px_150px_auto]">
              <div className="col-span-2 font-semibold sm:col-span-1 sm:pb-3">{s.name}</div>
              <label><span className="label text-xs">{s.pricingMethod === 'per_kg' ? 'Weight (kg)' : `How many ${unit.unit}s`}</span><input className="field py-2" inputMode="decimal" required value={l.quantity} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} /></label>
              <label><span className="label text-xs">₦ {unit.per}</span><input className="field py-2" inputMode="decimal" placeholder="Enter price" value={l.price} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} /></label>
              <button type="button" className="btn btn-ghost size-10 p-0 text-red-700" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label={`Remove ${s.name}`}><Trash2 className="size-4" /></button>
            </div>
          );
        })}
      </div>
      {unused.length > 0 && (
        <select className="field mt-3 w-auto py-2" value="" onChange={(e) => { const s = services.find((x) => x.id === e.target.value); if (s) setLines([...lines, { serviceId: s.id, quantity: s.pricingMethod === 'per_kg' ? '1' : '1', price: s.unitPriceKobo === null ? '' : koboToNairaString(s.unitPriceKobo) }]); }} aria-label="Add another service">
          <option value="">+ Add another service</option>
          {unused.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      )}
      <label className="mt-4 block"><span className="label">Note for the customer <span className="font-normal text-ink-mute">(optional)</span></span><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="For example: the bag was 1.5 kg heavier than you said" /></label>

      <div className="mt-5 rounded-2xl bg-suds p-4">
        {'q' in preview && preview.q ? (
          <>
            <div className="flex items-end justify-between"><span className="text-ink-soft">Final price</span><span className="font-display text-2xl font-extrabold text-teal-800">{formatNaira(preview.q.totalKobo)}</span></div>
            <p className="mt-1 text-sm text-ink-soft">{preview.ask ? 'This is different from what the customer saw, so they will be asked to agree before paying.' : 'Same as the booking, so the order goes straight to payment.'}</p>
          </>
        ) : <p className="text-sm text-orange-700">{'error' in preview ? preview.error : ''}</p>}
      </div>
      <button className="btn btn-primary mt-5" disabled={busy || !('q' in preview)}>{busy && <Spinner />}{'ask' in preview && preview.ask ? 'Send price to customer' : 'Confirm price'}</button>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </form>
  );
}

const CASH_STEPS = ['awaiting_payment', 'payment_failed', 'payment_confirmed', 'processing', 'quality_inspection', 'packaging', 'ready', 'out_for_delivery', 'awaiting_customer_collection', 'delivered', 'collected'];

export function StaffMoneyPanel({ order, canRecord, onChange }: { order: OrderDTO; canRecord: boolean; onChange: (o: OrderDTO) => void }) {
  const { settings } = useBusiness();
  const [cash, setCash] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (order.quotedTotalKobo === null) return null;
  const balance = order.balanceKobo ?? 0;
  const showCash = canRecord && settings.acceptsCash && balance > 0 && CASH_STEPS.includes(order.status);

  async function takeCash(e: FormEvent) {
    e.preventDefault();
    const k = nairaToKobo(cash || koboToNairaString(balance));
    if (!k) return setErr('Please enter a correct amount.');
    if (!confirm(`Record ${formatNaira(k)} cash received?`)) return;
    setBusy(true);
    setErr(null);
    try {
      onChange(await api<OrderDTO>(`/admin/orders/${order.id}/cash`, { body: { amountKobo: k } }));
      setCash('');
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : 'Could not record the payment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <h2 className="font-display text-xl font-bold">Payment</h2>
      <div className="mt-4"><MoneySummary order={order} /></div>
      {order.status === 'awaiting_customer_approval' && <Notice tone="warn" className="mt-4">Waiting for the customer to agree to the new price.</Notice>}
      {order.status === 'quotation_declined' && <Notice tone="warn" className="mt-4">The customer did not agree to the price. Call them, then weigh again or cancel the order.</Notice>}
      {order.quotation && (
        <details className="mt-4 rounded-2xl bg-suds px-4 py-3">
          <summary className="cursor-pointer font-semibold">Final price breakdown</summary>
          <div className="mt-3"><QuoteBreakdown quote={order.quotation} /></div>
        </details>
      )}
      <div className="mt-4"><PaymentsList order={order} staff={{ canRecord }} onChange={onChange} /></div>
      {showCash && (
        <form onSubmit={takeCash} className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-suds p-4">
          <label><span className="label text-xs">Cash received (₦)</span><input className="field w-40 py-2" inputMode="decimal" placeholder={koboToNairaString(balance)} value={cash} onChange={(e) => setCash(e.target.value)} /></label>
          <button className="btn btn-primary py-2" disabled={busy}>{busy ? <Spinner /> : <Plus className="size-4" />}Record cash</button>
        </form>
      )}
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </section>
  );
}
