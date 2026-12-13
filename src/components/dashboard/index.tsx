import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { STATUS_LABEL, CYCLE_STAGES, cycleStageIndex, type OrderStatus } from '@shared/orderStatus';
import { Porthole } from '@/components/brand/Porthole';
import { cn } from '@/lib/cn';

export function StatCard({ label, value, hint, tone = 'teal' }: { label: string; value: ReactNode; hint?: string; tone?: 'teal' | 'orange' | 'ink' }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-mute">{label}</div>
      <div className={cn('mt-2 font-display text-4xl font-extrabold', tone === 'teal' && 'text-teal-800', tone === 'orange' && 'text-orange-600', tone === 'ink' && 'text-ink')}>{value}</div>
      {hint && <div className="mt-1 text-sm text-ink-mute">{hint}</div>}
    </div>
  );
}

const STATUS_TONE: Partial<Record<OrderStatus, string>> = {
  awaiting_admin_review: 'bg-orange-100 text-orange-700',
  awaiting_customer_approval: 'bg-orange-100 text-orange-700',
  awaiting_payment: 'bg-orange-100 text-orange-700',
  payment_failed: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-100 text-slate-600',
  completed: 'bg-teal-700 text-white',
  delivered: 'bg-teal-100 text-teal-800',
  collected: 'bg-teal-100 text-teal-800',
  refund_pending: 'bg-orange-100 text-orange-700',
  refund_completed: 'bg-slate-100 text-slate-600',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold', STATUS_TONE[status] ?? 'bg-teal-50 text-teal-800')}>{STATUS_LABEL[status]}</span>;
}

/** The wash-cycle ring: six arcs around a mini porthole, filled up to the current stage. */
export function CycleRing({ status, size = 220 }: { status: OrderStatus; size?: number }) {
  const idx = cycleStageIndex(status);
  const n = CYCLE_STAGES.length;
  const r = 46;
  const gap = 6;
  const seg = 360 / n;
  const arc = (i: number) => {
    const a0 = ((i * seg + gap / 2 - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * seg - gap / 2 - 90) * Math.PI) / 180;
    return `M ${50 + r * Math.cos(a0)} ${50 + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${50 + r * Math.cos(a1)} ${50 + r * Math.sin(a1)}`;
  };
  const stopped = idx === -1;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0" aria-hidden>
        {CYCLE_STAGES.map((s, i) => (
          <path key={s.key} d={arc(i)} fill="none" strokeWidth={5} strokeLinecap="round" stroke={stopped ? '#e3ecea' : i < idx ? '#1a6a64' : i === idx ? '#e99548' : '#e3ecea'} />
        ))}
      </svg>
      <div className="absolute inset-[16%]">
        <Porthole spin={stopped || status === 'completed' ? 'still' : 'slow'} className="h-full w-full" />
      </div>
    </div>
  );
}

export function CycleSteps({ status }: { status: OrderStatus }) {
  const idx = cycleStageIndex(status);
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {CYCLE_STAGES.map((s, i) => (
        <li key={s.key} className={cn('rounded-2xl px-3 py-2.5 text-center text-xs font-bold ring-1', i < idx ? 'bg-teal-700 text-white ring-teal-700' : i === idx ? 'bg-orange-400 text-teal-950 ring-orange-400' : 'bg-white text-ink-mute ring-line')}>
          {s.label}
        </li>
      ))}
    </ol>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { to: string; label: string } }) {
  return (
    <div className="grid place-items-center rounded-[32px] bg-white px-6 py-14 text-center ring-1 ring-line">
      <Porthole spin="still" className="w-32" />
      <h2 className="mt-6 text-2xl font-bold">{title}</h2>
      <p className="mt-2 max-w-md text-ink-soft">{body}</p>
      {action && <Link to={action.to} className="btn btn-primary mt-6">{action.label}</Link>}
    </div>
  );
}

/** Placeholder for modules scheduled in later milestones: route, nav and permissions already exist. */
export function ModulePage({ title, intro, milestone, bullets }: { title: string; intro: string; milestone: string; bullets: string[] }) {
  return (
    <div>
      <div className="mb-8">
        <span className="rounded-full bg-orange-100 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-orange-700" title={milestone}>Coming soon</span>
        <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-ink-soft">{intro}</p>
      </div>
      <div className="grid gap-6 rounded-[32px] bg-white p-6 ring-1 ring-line sm:p-8 md:grid-cols-[auto_1fr] md:items-center">
        <Porthole spin="still" className="mx-auto w-36" />
        <div>
          <h2 className="font-display text-xl font-bold">What you will be able to do here</h2>
          <ul className="mt-3 grid gap-2">
            {bullets.map((b) => <li key={b} className="flex gap-2 text-ink-soft"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-orange-400" />{b}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
}
