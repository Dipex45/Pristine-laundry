import { Link, Navigate, useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { formatNaira } from '@shared/money';
import { METHOD_LABEL } from '@shared/payments';
import { useAuth } from '@/app/providers/AuthProvider';
import { useApi } from '@/hooks/useApi';
import { usePageTitle } from '@/lib/usePageTitle';
import type { PaymentMethod, QuotationDTO } from '@/types/order';

interface ReceiptData {
  payment: { id: string; reference: string; method: PaymentMethod; amountKobo: number; paidAt: string; refunds: { amountKobo: number; reason: string }[] };
  order: { id: string; number: string; customer: { name: string; phone: string | null; email: string } | null; quotation: QuotationDTO | null; quotedTotalKobo: number | null; paidKobo: number; balanceKobo: number | null };
  business: { name: string; branch: { address: string; city: string; state: string }; phone: string | null; email: string | null };
}

export default function ReceiptPage() {
  const { id } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { data: r, loading, error } = useApi<ReceiptData>(user ? `/payments/${id}/receipt` : null);
  usePageTitle(r ? `Receipt ${r.payment.reference}` : 'Receipt');

  if (!authLoading && !user) return <Navigate to={`/login?next=/receipt/${id}`} replace />;
  if (loading || authLoading) return <div className="grid min-h-dvh place-items-center"><span className="size-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" /></div>;
  if (error || !r) return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="text-3xl font-bold">Receipt not found</h1><Link to="/" className="btn btn-primary mt-6">Go home</Link></div></div>;

  const paidAt = new Date(r.payment.paidAt).toLocaleString('en-NG', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Lagos' });
  const back = user?.roles.some((x) => x !== 'customer' && x !== 'corporate_customer') ? `/admin/orders/${r.order.id}` : `/customer/orders/${r.order.id}`;

  return (
    <div className="min-h-dvh bg-[#f7faf9] px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-xl items-center justify-between print:hidden">
        <Link to={back} className="text-sm font-semibold text-teal-700 hover:underline">← Back to order</Link>
        <button className="btn btn-primary py-2" onClick={() => window.print()}><Printer className="size-4" />Print or save as PDF</button>
      </div>
      <article className="mx-auto max-w-xl rounded-[28px] bg-white p-8 ring-1 ring-line print:rounded-none print:ring-0">
        <header className="flex items-start justify-between gap-4 border-b border-dashed border-line pb-6">
          <div className="flex items-center gap-3">
            <img src="/brand/pristine-logo.png" alt="" className="size-14 rounded-full" />
            <div>
              <div className="font-display text-xl font-extrabold">{r.business.name}</div>
              <div className="text-sm text-ink-soft">{r.business.branch.address}, {r.business.branch.city}</div>
              {r.business.phone && <div className="text-sm text-ink-soft">{r.business.phone}</div>}
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-teal-700">Receipt</div>
            <div className="mt-1 font-mono text-sm font-bold">{r.payment.reference}</div>
          </div>
        </header>

        <dl className="mt-6 grid grid-cols-2 gap-4 text-[15px]">
          <div><dt className="text-sm text-ink-mute">Customer</dt><dd className="font-semibold">{r.order.customer?.name}</dd>{r.order.customer?.phone && <dd className="text-sm text-ink-soft">{r.order.customer.phone}</dd>}</div>
          <div className="text-right"><dt className="text-sm text-ink-mute">Order</dt><dd className="font-semibold">{r.order.number}</dd></div>
          <div><dt className="text-sm text-ink-mute">Paid on</dt><dd className="font-semibold">{paidAt}</dd></div>
          <div className="text-right"><dt className="text-sm text-ink-mute">Paid by</dt><dd className="font-semibold">{METHOD_LABEL[r.payment.method]}</dd></div>
        </dl>

        {r.order.quotation && (
          <table className="mt-6 w-full text-[15px]">
            <thead><tr className="border-b border-line text-left text-sm text-ink-mute"><th className="pb-2 font-semibold">Item</th><th className="pb-2 text-right font-semibold">Amount</th></tr></thead>
            <tbody className="divide-y divide-line">
              {r.order.quotation.items.map((i, n) => (
                <tr key={n}><td className="py-2">{i.description}{i.serviceId.startsWith('svc_') && <span className="text-ink-mute"> ({i.quantity} × {formatNaira(i.unitPriceKobo)})</span>}</td><td className="py-2 text-right">{formatNaira(i.totalKobo)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-ink"><td className="pt-2 font-semibold">Order total</td><td className="pt-2 text-right font-semibold">{formatNaira(r.order.quotedTotalKobo)}</td></tr></tfoot>
          </table>
        )}

        <div className="mt-6 rounded-2xl bg-teal-700 p-5 text-white">
          <div className="flex items-end justify-between"><span className="text-teal-100">Amount paid</span><span className="font-display text-3xl font-extrabold">{formatNaira(r.payment.amountKobo)}</span></div>
          {r.payment.refunds.map((f, n) => <div key={n} className="mt-2 flex justify-between text-sm text-teal-100"><span>Refunded ({f.reason})</span><span>-{formatNaira(f.amountKobo)}</span></div>)}
        </div>
        <div className="mt-3 flex justify-between text-sm text-ink-soft"><span>Total paid on this order</span><span className="font-semibold">{formatNaira(r.order.paidKobo)}</span></div>
        <div className="flex justify-between text-sm text-ink-soft"><span>Left to pay</span><span className="font-semibold">{formatNaira(r.order.balanceKobo)}</span></div>

        <p className="mt-8 border-t border-dashed border-line pt-5 text-center text-sm text-ink-mute">Thank you for choosing {r.business.name}.</p>
      </article>
    </div>
  );
}
