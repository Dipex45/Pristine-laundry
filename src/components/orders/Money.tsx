import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Building2, CheckCircle2, Clock3, CreditCard, Receipt, XCircle } from 'lucide-react';
import { formatNaira, nairaToKobo } from '@shared/money';
import { METHOD_LABEL } from '@shared/payments';
import type { OrderDTO, PaymentDTO, QuotationDTO } from '@/types/order';
import { fmtDateTime } from '@/components/dashboard';
import { Notice, Spinner } from '@/components/ui';
import { api, ApiError } from '@/services/api';
import { cn } from '@/lib/cn';

export const METHOD_ICON = { paystack: CreditCard, bank_transfer: Building2, cash: Banknote };

/** Shows what the order costs, what has been paid, and what is left. */
export function MoneySummary({ order }: { order: OrderDTO }) {
  if (order.quotedTotalKobo === null) return null;
  const done = (order.balanceKobo ?? 0) === 0 && order.paidKobo > 0;
  const box = 'flex items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:block';
  const label = 'font-mono text-[10px] font-bold uppercase tracking-wider';
  const value = 'font-display text-xl font-extrabold sm:mt-1';
  return (
    <div className={cn('grid gap-2 sm:gap-3', order.refundedKobo > 0 ? 'sm:grid-cols-4' : 'sm:grid-cols-3')}>
      <div className={cn(box, 'bg-suds')}><div className={cn(label, 'text-ink-mute')}>Final price</div><div className={value}>{formatNaira(order.quotedTotalKobo)}</div></div>
      <div className={cn(box, 'bg-suds')}><div className={cn(label, 'text-ink-mute')}>Paid</div><div className={cn(value, 'text-teal-800')}>{formatNaira(order.paidKobo)}</div></div>
      {order.refundedKobo > 0 && <div className={cn(box, 'bg-suds')}><div className={cn(label, 'text-ink-mute')}>Given back</div><div className={cn(value, 'text-orange-600')}>{formatNaira(order.refundedKobo)}</div></div>}
      <div className={cn(box, done ? 'bg-teal-700 text-white' : 'bg-orange-50')}><div className={cn(label, done ? 'text-teal-100' : 'text-orange-700')}>{done ? 'All paid' : 'Left to pay'}</div><div className={value}>{formatNaira(order.balanceKobo)}</div></div>
    </div>
  );
}

export function QuoteBreakdown({ quote, booked }: { quote: QuotationDTO; booked?: number | null }) {
  return (
    <div>
      <table className="w-full text-[15px]">
        <tbody className="divide-y divide-line">
          {quote.items.map((i, n) => (
            <tr key={n}>
              <td className="py-2.5">{i.description}</td>
              <td className="py-2.5 text-ink-soft">{i.serviceId.startsWith('svc_') ? `${i.quantity} × ${formatNaira(i.unitPriceKobo)}` : ''}</td>
              <td className="py-2.5 text-right font-semibold">{formatNaira(i.totalKobo)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink"><td colSpan={2} className="pt-3 font-bold">Final price</td><td className="pt-3 text-right font-display text-xl font-extrabold text-teal-800">{formatNaira(quote.totalKobo)}</td></tr>
          {booked !== undefined && booked !== null && booked !== quote.totalKobo && <tr><td colSpan={2} className="pt-1 text-sm text-ink-mute">Price when you booked</td><td className="pt-1 text-right text-sm text-ink-mute line-through">{formatNaira(booked)}</td></tr>}
        </tfoot>
      </table>
      {quote.reason && <p className="mt-3 rounded-2xl bg-linen px-4 py-3 text-sm text-ink-soft">Note from us: {quote.reason}</p>}
    </div>
  );
}

const STATUS_CHIP = {
  pending: { label: 'Checking', cls: 'bg-orange-100 text-orange-700', icon: Clock3 },
  succeeded: { label: 'Paid', cls: 'bg-teal-50 text-teal-800', icon: CheckCircle2 },
  failed: { label: 'Not received', cls: 'bg-red-50 text-red-700', icon: XCircle },
};

export function PaymentStatusChip({ status }: { status: PaymentDTO['status'] }) {
  const c = STATUS_CHIP[status];
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', c.cls)}><c.icon className="size-3.5" />{c.label}</span>;
}

/** A list of the payments on one order. Staff get confirm / reject / refund buttons. */
export function PaymentsList({ order, staff, onChange }: { order: OrderDTO; staff?: { canRecord: boolean }; onChange?: (o: OrderDTO) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refundFor, setRefundFor] = useState<string | null>(null);
  const [refund, setRefund] = useState({ amount: '', reason: '' });

  if (!order.payments.length) return null;

  async function act(key: string, fn: () => Promise<OrderDTO>) {
    setBusy(key);
    setErr(null);
    try {
      onChange?.(await fn());
      setRefundFor(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <ul className="divide-y divide-line">
        {order.payments.map((p) => {
          const Icon = METHOD_ICON[p.method];
          const refunded = p.refunds.filter((r) => r.status === 'paid').reduce((a, r) => a + r.amountKobo, 0);
          return (
            <li key={p.id} className="py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="grid size-10 place-items-center rounded-xl bg-suds text-teal-700"><Icon className="size-5" /></span>
                <div className="min-w-40 flex-1">
                  <div className="font-semibold">{formatNaira(p.amountKobo)} <span className="font-normal text-ink-soft">· {METHOD_LABEL[p.method]}</span></div>
                  <div className="text-sm text-ink-mute">{fmtDateTime(p.createdAt)}{p.customerReference ? ` · From: ${p.customerReference}` : ''}</div>
                  {p.note && p.status !== 'succeeded' && <div className="text-sm text-ink-soft">{p.note}</div>}
                  {refunded > 0 && <div className="text-sm text-orange-700">Refunded {formatNaira(refunded)}</div>}
                  {p.refunds.some((r) => r.status === 'requested') && <div className="text-sm text-orange-700">Refund waiting for the owner</div>}
                </div>
                <PaymentStatusChip status={p.status} />
                {p.status === 'succeeded' && <Link to={`/receipt/${p.id}`} className="btn btn-ghost py-2 text-sm"><Receipt className="size-4" />Receipt</Link>}
                {staff?.canRecord && p.status === 'pending' && p.method === 'bank_transfer' && (
                  <>
                    <button className="btn btn-primary py-2 text-sm" disabled={!!busy} onClick={() => confirm(`Only confirm if you can see ${formatNaira(p.amountKobo)} in the bank account. Confirm?`) && act(p.id + 'c', () => api(`/admin/payments/${p.id}/confirm`, { body: {} }))}>{busy === p.id + 'c' && <Spinner />}Money received</button>
                    <button className="btn btn-ghost py-2 text-sm text-red-700" disabled={!!busy} onClick={() => { const note = prompt('Why? The customer will see this.'); if (note) void act(p.id + 'r', () => api(`/admin/payments/${p.id}/reject`, { body: { note } })); }}>Not received</button>
                  </>
                )}
                {staff?.canRecord && p.status === 'succeeded' && refunded < p.amountKobo && (
                  <button className="btn btn-ghost py-2 text-sm" onClick={() => { setRefundFor(refundFor === p.id ? null : p.id); setRefund({ amount: String((p.amountKobo - refunded) / 100), reason: '' }); }}>Refund</button>
                )}
              </div>
              {refundFor === p.id && (
                <form
                  className="mt-3 grid gap-3 rounded-2xl bg-orange-50 p-4 sm:grid-cols-[140px_1fr_auto] sm:items-end"
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    const k = nairaToKobo(refund.amount);
                    if (!k) return setErr('Please enter a correct amount.');
                    void act(p.id + 'f', () => api(`/admin/payments/${p.id}/refunds`, { body: { amountKobo: k, reason: refund.reason } }));
                  }}
                >
                  <label><span className="label text-xs">Amount (₦)</span><input className="field py-2" inputMode="decimal" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></label>
                  <label><span className="label text-xs">Why?</span><input className="field py-2" required minLength={3} value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} placeholder="For example: a shirt was damaged" /></label>
                  <button className="btn btn-primary py-2" disabled={!!busy}>{busy === p.id + 'f' && <Spinner />}Ask owner to refund</button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </div>
  );
}
