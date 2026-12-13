import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, CreditCard, Copy, Banknote, Check } from 'lucide-react';
import { formatNaira, koboToNairaString, nairaToKobo } from '@shared/money';
import type { OrderDTO, PaymentOptions } from '@/types/order';
import { MoneySummary, PaymentsList, QuoteBreakdown } from '@/components/orders/Money';
import { Notice, Spinner } from '@/components/ui';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { cn } from '@/lib/cn';

/** Shown when we weighed the clothes and the price changed: the customer agrees or not. */
export function QuoteDecision({ order, onChange }: { order: OrderDTO; onChange: (o: OrderDTO) => void }) {
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (order.status !== 'awaiting_customer_approval' || !order.quotation) return null;

  async function decide(d: 'approve' | 'decline') {
    if (d === 'decline' && !confirm('Are you sure? We will contact you about what to do next.')) return;
    setBusy(d);
    setErr(null);
    try {
      onChange(await api<OrderDTO>(`/orders/${order.id}/quotation/${d}`, { method: 'POST' }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-[28px] bg-white p-6 ring-2 ring-orange-300 sm:p-8">
      <span className="eyebrow text-orange-700"><span className="size-1.5 rounded-full bg-orange-400" />Please check</span>
      <h2 className="mt-2 text-2xl font-bold">We weighed your clothes. Here is the final price.</h2>
      <p className="mt-1 text-ink-soft">The price is different from when you booked. Do you agree? You pay nothing until you agree.</p>
      <div className="mt-5"><QuoteBreakdown quote={order.quotation} booked={order.estimate.complete ? order.estimate.totalKobo : null} /></div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button className="btn btn-primary px-7" disabled={!!busy} onClick={() => decide('approve')}>{busy === 'approve' && <Spinner />}I agree</button>
        <button className="btn btn-ghost" disabled={!!busy} onClick={() => decide('decline')}>{busy === 'decline' && <Spinner />}I do not agree</button>
      </div>
      {err && <Notice tone="error" className="mt-4">{err}</Notice>}
    </section>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-teal-700 hover:bg-teal-50" onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}{done ? 'Copied' : 'Copy'}
    </button>
  );
}

/** Ways to pay once the final price is set. */
export function PayPanel({ order, onChange }: { order: OrderDTO; onChange: (o: OrderDTO) => void }) {
  const { data: opts } = useApi<PaymentOptions>('/payments/options');
  const [tab, setTab] = useState<'online' | 'bank' | 'cash' | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [bank, setBank] = useState({ amount: '', from: '' });

  const payable = order.status === 'awaiting_payment' || order.status === 'payment_failed';
  const balance = order.balanceKobo ?? 0;
  const waitingTransfer = order.payments.some((p) => p.method === 'bank_transfer' && p.status === 'pending');

  useEffect(() => {
    if (!opts || tab) return;
    setTab(opts.online ? 'online' : opts.bankTransfer ? 'bank' : 'cash');
  }, [opts, tab]);
  useEffect(() => setBank((b) => ({ ...b, amount: koboToNairaString(balance) })), [balance]);

  if (!payable || balance <= 0 || !opts) return null;

  async function payOnline() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ authorizationUrl: string }>('/payments/initialize', { body: { orderId: order.id } });
      window.location.assign(r.authorizationUrl);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'We could not start the payment. Please try again.');
      setBusy(false);
    }
  }

  async function reportTransfer(e: FormEvent) {
    e.preventDefault();
    const k = nairaToKobo(bank.amount);
    if (!k) return setErr('Please enter the amount you sent.');
    setBusy(true);
    setErr(null);
    try {
      onChange(await api<OrderDTO>('/payments/bank-transfer', { body: { orderId: order.id, amountKobo: k, customerReference: bank.from } }));
      setSent(true);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : 'That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    opts.online && { id: 'online' as const, label: 'Pay online', icon: CreditCard },
    opts.bankTransfer && { id: 'bank' as const, label: 'Bank transfer', icon: Building2 },
    opts.cash && { id: 'cash' as const, label: 'Cash', icon: Banknote },
  ].filter(Boolean) as { id: 'online' | 'bank' | 'cash'; label: string; icon: typeof CreditCard }[];

  return (
    <section className="rounded-[28px] bg-white p-6 ring-2 ring-teal-300 sm:p-8">
      <span className="eyebrow"><span className="size-1.5 rounded-full bg-orange-400" />Payment</span>
      <h2 className="mt-2 text-2xl font-bold">Pay {formatNaira(balance)}</h2>
      {order.status === 'payment_failed' && <Notice tone="warn" className="mt-3">Your last payment did not go through. Please try again.</Notice>}
      <div className="mt-5" role="tablist">
        <div className={cn('grid gap-2', tabs.length === 3 ? 'grid-cols-3' : tabs.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} type="button" onClick={() => { setTab(t.id); setErr(null); }} className={cn('flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-semibold ring-1 transition', tab === t.id ? 'bg-teal-700 text-white ring-teal-700' : 'bg-white text-ink-soft ring-line hover:ring-teal-300')}>
              <t.icon className="size-4" />{t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'online' && (
        <div className="mt-5">
          <p className="text-ink-soft">Pay with your card, bank app, USSD or bank transfer through Paystack. You will come back here after paying.</p>
          {opts.onlineMode === 'test' && <Notice tone="warn" className="mt-3">Test mode: no real money will be taken.</Notice>}
          <button className="btn btn-accent mt-5 px-7 py-3.5 text-base" disabled={busy} onClick={payOnline}>{busy && <Spinner />}Pay {formatNaira(balance)} now</button>
        </div>
      )}

      {tab === 'bank' && (
        <div className="mt-5">
          {waitingTransfer || sent ? (
            <Notice tone="success">Thank you. We are checking our bank account for your transfer. We will confirm it as soon as we see it.</Notice>
          ) : (
            <>
              {opts.bankDetails ? (
                <div className="rounded-2xl bg-suds p-4">
                  <p className="text-sm text-ink-soft">Send {formatNaira(balance)} to:</p>
                  <dl className="mt-2 grid gap-1.5 text-[15px]">
                    <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Bank</dt><dd className="font-semibold">{opts.bankDetails.bankName}</dd></div>
                    <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Account name</dt><dd className="font-semibold">{opts.bankDetails.accountName}</dd></div>
                    <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Account number</dt><dd className="flex items-center gap-1 font-mono text-lg font-bold">{opts.bankDetails.accountNumber}<CopyButton text={opts.bankDetails.accountNumber} /></dd></div>
                  </dl>
                  <p className="mt-3 text-sm text-ink-soft">Please write your order number <strong>{order.number}</strong> as the narration.</p>
                </div>
              ) : (
                <Notice>Please call or message us for our bank account details.</Notice>
              )}
              <form onSubmit={reportTransfer} className="mt-4 grid gap-4 sm:grid-cols-[160px_1fr]">
                <label><span className="label">Amount you sent (₦)</span><input className="field" inputMode="decimal" required value={bank.amount} onChange={(e) => setBank({ ...bank, amount: e.target.value })} /></label>
                <label><span className="label">Name on the account you paid from</span><input className="field" required minLength={2} value={bank.from} onChange={(e) => setBank({ ...bank, from: e.target.value })} placeholder="So we can find your transfer" /></label>
                <div className="sm:col-span-2"><button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}I have sent the money</button></div>
              </form>
              <p className="mt-3 text-sm text-ink-mute">We only mark your order as paid after we see the money in our account. A screenshot alone is not enough.</p>
            </>
          )}
        </div>
      )}

      {tab === 'cash' && (
        <div className="mt-5">
          <p className="text-ink-soft">You can pay cash at our shop, or to our rider when we deliver. We will give you a receipt.</p>
        </div>
      )}
      {err && <Notice tone="error" className="mt-4">{err}</Notice>}
    </section>
  );
}

/** Payments already made on this order, with receipts. */
export function OrderPayments({ order }: { order: OrderDTO }) {
  if (order.quotedTotalKobo === null) return null;
  return (
    <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <h2 className="font-display text-xl font-bold">Payment</h2>
      <div className="mt-4"><MoneySummary order={order} /></div>
      {order.quotation && order.status !== 'awaiting_customer_approval' && (
        <details className="mt-4 rounded-2xl bg-suds px-4 py-3">
          <summary className="cursor-pointer font-semibold">See the final price breakdown</summary>
          <div className="mt-3"><QuoteBreakdown quote={order.quotation} /></div>
        </details>
      )}
      <div className="mt-4"><PaymentsList order={order} /></div>
    </section>
  );
}

/** When Paystack sends the customer back with ?reference=..., ask our server to check it. */
export function usePaystackReturn(onOrder: (o: OrderDTO) => void) {
  const [params, setParams] = useSearchParams();
  const ref = params.get('reference') || params.get('trxref');
  const [state, setState] = useState<'idle' | 'checking' | 'paid' | 'failed' | 'pending'>('idle');
  const ran = useRef(false);
  useEffect(() => {
    if (!ref || ran.current) return;
    ran.current = true;
    setState('checking');
    api<{ status: 'pending' | 'succeeded' | 'failed'; order: OrderDTO }>(`/payments/verify/${encodeURIComponent(ref)}`)
      .then((r) => {
        onOrder(r.order);
        setState(r.status === 'succeeded' ? 'paid' : r.status === 'failed' ? 'failed' : 'pending');
      })
      .catch(() => setState('pending'))
      .finally(() => {
        params.delete('reference');
        params.delete('trxref');
        setParams(params, { replace: true });
      });
  }, [ref, onOrder, params, setParams]);
  return state;
}
