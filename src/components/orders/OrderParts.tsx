import { formatNaira } from '@shared/money';
import { STATUS_LABEL } from '@shared/orderStatus';
import type { OrderDTO } from '@/types/order';
import { FULFIL_LABEL } from '@/types/order';
import { fmtDateTime } from '@/components/dashboard';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { to12h } from '@/lib/hours';

export function OrderLines({ order }: { order: OrderDTO }) {
  const e = order.estimate;
  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <h2 className="font-display text-xl font-bold">Items & estimate</h2>
      <table className="mt-4 w-full text-[15px]">
        <tbody className="divide-y divide-line">
          {order.lines.map((l) => (
            <tr key={l.serviceId}>
              <td className="py-2.5">{l.name}</td>
              <td className="py-2.5 text-ink-soft">{l.quantity}{l.method === 'per_kg' ? ' kg' : ' ×'}</td>
              <td className="py-2.5 text-right font-semibold">{l.unitPriceKobo === null ? 'TBC' : formatNaira(e.lines.find((x) => x.serviceId === l.serviceId)?.totalKobo ?? null)}</td>
            </tr>
          ))}
          {e.logisticsFeesKobo > 0 && <tr><td className="py-2.5" colSpan={2}>Pickup / delivery</td><td className="py-2.5 text-right font-semibold">{formatNaira(e.logisticsFeesKobo)}</td></tr>}
          {e.expressFeeKobo > 0 && <tr><td className="py-2.5" colSpan={2}>Express</td><td className="py-2.5 text-right font-semibold">{formatNaira(e.expressFeeKobo)}</td></tr>}
          {e.discountKobo > 0 && <tr><td className="py-2.5" colSpan={2}>Discount</td><td className="py-2.5 text-right font-semibold">-{formatNaira(e.discountKobo)}</td></tr>}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink">
            <td className="pt-3 font-bold" colSpan={2}>{e.complete ? 'Estimated total' : 'Estimated so far'}</td>
            <td className="pt-3 text-right font-display text-xl font-extrabold text-teal-800">{e.complete || e.totalKobo > 0 ? formatNaira(e.totalKobo) : 'After inspection'}</td>
          </tr>
        </tfoot>
      </table>
      {e.pending.length > 0 && <p className="mt-3 text-sm text-ink-mute">To confirm after inspection: {e.pending.join('; ')}.</p>}
    </div>
  );
}

export function OrderMeta({ order }: { order: OrderDTO }) {
  const { settings } = useBusiness();
  const slot = order.pickup ? settings.slots.find((s) => s.id === order.pickup!.slotId) : null;
  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <h2 className="font-display text-xl font-bold">Details</h2>
      <dl className="mt-4 grid gap-3 text-[15px]">
        <div className="flex justify-between gap-4"><dt className="text-ink-soft">Handover</dt><dd className="font-semibold">{FULFIL_LABEL[order.fulfilment]}</dd></div>
        {order.pickup && <div className="flex justify-between gap-4"><dt className="text-ink-soft">Pickup</dt><dd className="text-right font-semibold">{order.pickup.date}{slot ? ` · ${slot.label} (${to12h(slot.start)} to ${to12h(slot.end)})` : ''}</dd></div>}
        {order.address && <div className="flex justify-between gap-4"><dt className="text-ink-soft">Address</dt><dd className="text-right font-semibold">{order.address.line}{order.address.landmark ? <span className="block font-normal text-ink-soft">{order.address.landmark}</span> : null}</dd></div>}
        <div className="flex justify-between gap-4"><dt className="text-ink-soft">Express</dt><dd className="font-semibold">{order.express ? 'Yes' : 'No'}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-ink-soft">Payment</dt><dd className="font-semibold capitalize">{order.paymentStatus.replace('_', ' ')}</dd></div>
        {order.specialGarments && <div className="flex justify-between gap-4"><dt className="text-ink-soft">Special garments</dt><dd className="font-semibold">Yes</dd></div>}
        {order.instructions && <div><dt className="text-ink-soft">Instructions</dt><dd className="mt-1 rounded-2xl bg-suds px-3 py-2">{order.instructions}</dd></div>}
      </dl>
    </div>
  );
}

export function OrderHistory({ order }: { order: OrderDTO }) {
  const items = [...order.history].reverse();
  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <h2 className="font-display text-xl font-bold">History</h2>
      <ol className="mt-5">
        {items.map((h, i) => (
          <li key={i} className="relative flex gap-4 pb-5 last:pb-0">
            {i < items.length - 1 && <span aria-hidden className="absolute left-[7px] top-5 h-full w-0.5 bg-line" />}
            <span className={`relative mt-1.5 size-4 shrink-0 rounded-full ring-4 ${i === 0 ? 'bg-orange-400 ring-orange-100' : 'bg-teal-600 ring-teal-50'}`} />
            <div className="min-w-0">
              <div className="font-semibold">{STATUS_LABEL[h.to]}</div>
              <div className="text-sm text-ink-mute">{fmtDateTime(h.at)} · {h.byName}</div>
              {h.note && <div className="mt-1 text-sm text-ink-soft">{h.note}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
