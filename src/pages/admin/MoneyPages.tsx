import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { formatNaira, nairaToKobo } from '@shared/money';
import { METHOD_LABEL } from '@shared/payments';
import { can } from '@shared/roles';
import { PortalHeader } from '@/app/layouts/PortalLayout';
import { EmptyState, StatCard, fmtDateTime } from '@/components/dashboard';
import { METHOD_ICON, PaymentStatusChip } from '@/components/orders/Money';
import { Notice, Spinner } from '@/components/ui';
import { useAuth } from '@/app/providers/AuthProvider';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';
import type { PaymentDTO, PaymentMethod } from '@/types/order';
import { cn } from '@/lib/cn';

interface PaymentRow {
  id: string;
  method: PaymentMethod;
  amountKobo: number;
  status: PaymentDTO['status'];
  reference: string;
  customerReference: string | null;
  note: string | null;
  createdAt: string;
  order: { id: string; number: string; customer: { name: string; phone: string | null } };
}

export function AdminPayments() {
  usePageTitle('Payments');
  const { user } = useAuth();
  const [filter, setFilter] = useState<'check' | 'all' | 'failed'>('check');
  const path = filter === 'check' ? '/admin/payments?status=pending&method=bank_transfer' : filter === 'failed' ? '/admin/payments?status=failed' : '/admin/payments';
  const { data, loading, reload } = useApi<{ payments: PaymentRow[]; today: { method: PaymentMethod; amountKobo: number }[]; onlineMode: 'test' | 'live' | null }>(path);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canRecord = can(user!.roles, 'payments.record');
  const today = (m: PaymentMethod) => data?.today.find((t) => t.method === m)?.amountKobo ?? 0;

  async function decide(p: PaymentRow, confirmIt: boolean) {
    const note = confirmIt ? null : prompt('Why? The customer will see this.');
    if (!confirmIt && !note) return;
    if (confirmIt && !confirm(`Only confirm if you can see ${formatNaira(p.amountKobo)} from "${p.customerReference}" in the bank account. Confirm?`)) return;
    setBusy(p.id);
    setErr(null);
    try {
      await api(`/admin/payments/${p.id}/${confirmIt ? 'confirm' : 'reject'}`, { body: { note } });
      reload();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'That did not work.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PortalHeader title="Payments" intro="Money received today, and bank transfers you need to check." />
      {data && data.onlineMode === null && <Notice className="mb-4">Online payment (Paystack) is not set up yet. Customers can pay by bank transfer or cash.</Notice>}
      {data?.onlineMode === 'test' && <Notice tone="warn" className="mb-4">Paystack is in test mode. No real money is taken online.</Notice>}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Online today" value={formatNaira(today('paystack'))} />
        <StatCard label="Transfers today" value={formatNaira(today('bank_transfer'))} tone="ink" />
        <StatCard label="Cash today" value={formatNaira(today('cash'))} tone="ink" />
      </div>
      <div className="mb-4 mt-8 flex flex-wrap gap-2" role="tablist">
        {([['check', 'Transfers to check'], ['all', 'All payments'], ['failed', 'Failed']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={cn('rounded-full px-4 py-2 text-sm font-semibold ring-1 transition', filter === k ? 'bg-teal-700 text-white ring-teal-700' : 'bg-white text-ink-soft ring-line hover:ring-teal-300')}>{l}</button>
        ))}
      </div>
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}
      {loading && !data ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.payments.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {data.payments.map((p) => {
            const Icon = METHOD_ICON[p.method];
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
                <span className="grid size-10 place-items-center rounded-xl bg-suds text-teal-700"><Icon className="size-5" /></span>
                <div className="min-w-48 flex-1">
                  <div className="font-semibold">{formatNaira(p.amountKobo)} <span className="font-normal text-ink-soft">· {METHOD_LABEL[p.method]}</span></div>
                  <div className="text-sm text-ink-mute"><Link to={`/admin/orders/${p.order.id}`} className="font-semibold text-teal-700 hover:underline">{p.order.number}</Link> · {p.order.customer.name} · {fmtDateTime(p.createdAt)}</div>
                  {p.customerReference && <div className="text-sm">Paid from: <strong>{p.customerReference}</strong></div>}
                </div>
                <PaymentStatusChip status={p.status} />
                {p.status === 'succeeded' && <Link to={`/receipt/${p.id}`} className="btn btn-ghost py-2 text-sm">Receipt</Link>}
                {canRecord && p.status === 'pending' && p.method === 'bank_transfer' && (
                  <span className="flex gap-2">
                    <button className="btn btn-primary py-2 text-sm" disabled={!!busy} onClick={() => decide(p, true)}>{busy === p.id && <Spinner />}Money received</button>
                    <button className="btn btn-ghost py-2 text-sm text-red-700" disabled={!!busy} onClick={() => decide(p, false)}>Not received</button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : <EmptyState title={filter === 'check' ? 'No transfers to check' : 'No payments yet'} body={filter === 'check' ? 'When a customer says they have sent a bank transfer, it shows here for you to confirm.' : 'Payments will show here.'} />}
    </div>
  );
}

interface RefundRow {
  id: string;
  amountKobo: number;
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'paid';
  createdAt: string;
  payment: { id: string; method: PaymentMethod; amountKobo: number; order: { id: string; number: string; customer: { name: string } } };
}

const REFUND_CHIP = { requested: 'bg-orange-100 text-orange-700', approved: 'bg-teal-50 text-teal-800', paid: 'bg-teal-700 text-white', rejected: 'bg-slate-100 text-slate-600' };
const REFUND_LABEL = { requested: 'Waiting for owner', approved: 'Sending', paid: 'Refunded', rejected: 'Not approved' };

export function AdminRefunds() {
  usePageTitle('Refunds');
  const { user } = useAuth();
  const { data, loading, reload } = useApi<RefundRow[]>('/admin/refunds');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canApprove = can(user!.roles, 'refunds.approve');

  async function decide(r: RefundRow, approve: boolean) {
    const msg = approve
      ? r.payment.method === 'paystack' ? `Send ${formatNaira(r.amountKobo)} back to the customer through Paystack?` : `Have you paid ${formatNaira(r.amountKobo)} back to the customer (cash or transfer)? This records it as refunded.`
      : 'Do not approve this refund?';
    if (!confirm(msg)) return;
    setBusy(r.id);
    setErr(null);
    try {
      await api(`/admin/refunds/${r.id}/${approve ? 'approve' : 'reject'}`, { body: {} });
      reload();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'That did not work.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PortalHeader title="Refunds" intro={canApprove ? 'Staff ask for refunds from an order page. You approve them here.' : 'Refunds staff have asked for. Only the owner can approve them.'} />
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}
      {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
              <div className="min-w-48 flex-1">
                <div className="font-semibold">{formatNaira(r.amountKobo)} <span className="font-normal text-ink-soft">of {formatNaira(r.payment.amountKobo)} · {METHOD_LABEL[r.payment.method]}</span></div>
                <div className="text-sm text-ink-mute"><Link to={`/admin/orders/${r.payment.order.id}`} className="font-semibold text-teal-700 hover:underline">{r.payment.order.number}</Link> · {r.payment.order.customer.name} · {fmtDateTime(r.createdAt)}</div>
                <div className="text-sm">Why: {r.reason}</div>
              </div>
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', REFUND_CHIP[r.status])}>{REFUND_LABEL[r.status]}</span>
              {canApprove && r.status === 'requested' && (
                <span className="flex gap-2">
                  <button className="btn btn-primary py-2 text-sm" disabled={!!busy} onClick={() => decide(r, true)}>{busy === r.id && <Spinner />}Approve</button>
                  <button className="btn btn-ghost py-2 text-sm text-red-700" disabled={!!busy} onClick={() => decide(r, false)}>Do not approve</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No refunds" body="When staff ask for a refund on an order, it shows here." />}
    </div>
  );
}

const EXPENSE_TYPES = ['Detergent and soap', 'Fuel', 'Electricity', 'Water', 'Staff pay', 'Rent', 'Repairs', 'Packaging', 'Transport', 'Other'];

interface ExpenseRow { id: string; category: string; amountKobo: number; note: string | null; spentOn: string; createdBy: { name: string } }

export function AdminExpenses() {
  usePageTitle('Expenses');
  const { data, loading, reload } = useApi<{ expenses: ExpenseRow[]; monthTotalKobo: number }>('/admin/expenses');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
  const [f, setF] = useState({ category: EXPENSE_TYPES[0], amount: '', note: '', spentOn: today });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    const k = nairaToKobo(f.amount);
    if (!k) return setMsg({ tone: 'error', text: 'Please enter a correct amount.' });
    setBusy(true);
    setMsg(null);
    try {
      await api('/admin/expenses', { body: { category: f.category, amountKobo: k, note: f.note || null, spentOn: f.spentOn } });
      setF({ ...f, amount: '', note: '' });
      setMsg({ tone: 'success', text: 'Saved.' });
      reload();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PortalHeader title="Expenses" intro="Write down what you spend so you can see your real profit." />
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="grid content-start gap-4">
          <StatCard label="Spent this month" value={formatNaira(data?.monthTotalKobo ?? 0)} tone="orange" />
          <form onSubmit={add} className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-display text-xl font-bold">Add an expense</h2>
            <div className="mt-4 grid gap-4">
              <label><span className="label">What for?</span><select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{EXPENSE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label><span className="label">Amount (₦)</span><input className="field" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
              <label><span className="label">Date</span><input className="field" type="date" required max={today} value={f.spentOn} onChange={(e) => setF({ ...f, spentOn: e.target.value })} /></label>
              <label><span className="label">Note <span className="font-normal text-ink-mute">(optional)</span></span><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} /></label>
            </div>
            <button className="btn btn-primary mt-5" disabled={busy}>{busy && <Spinner />}Save expense</button>
            {msg && <Notice tone={msg.tone} className="mt-3">{msg.text}</Notice>}
          </form>
        </div>
        {loading ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : data && data.expenses.length ? (
          <ul className="divide-y divide-line self-start overflow-hidden rounded-3xl bg-white ring-1 ring-line">
            {data.expenses.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3.5">
                <span className="w-28 text-sm text-ink-mute">{new Date(x.spentOn).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span>
                <span className="min-w-40 flex-1"><span className="font-semibold">{x.category}</span>{x.note && <span className="block text-sm text-ink-soft">{x.note}</span>}</span>
                <span className="text-sm text-ink-mute">{x.createdBy.name}</span>
                <span className="w-28 text-right font-semibold">{formatNaira(x.amountKobo)}</span>
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No expenses yet" body="Add what you spend on soap, fuel, electricity and so on." />}
      </div>
    </div>
  );
}
