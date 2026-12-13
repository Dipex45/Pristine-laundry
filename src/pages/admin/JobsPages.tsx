import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, Phone } from 'lucide-react';
import { PortalHeader } from '@/app/layouts/PortalLayout';
import { EmptyState } from '@/components/dashboard';
import { Notice } from '@/components/ui';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { cn } from '@/lib/cn';
import { JOB_STATUS, mapsLink, to12, type JobDTO } from '@/features/logistics/types';
import { STATUS_LABEL, type OrderStatus } from '@shared/orderStatus';

interface Board { date: string; pickups: JobDTO[]; deliveries: JobDTO[]; riders: { id: string; name: string }[]; slots: { id: string; label: string; start: string; end: string }[] }

const lagosToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
const shift = (d: string, days: number) => new Date(Date.parse(d + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
const pretty = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function DayPicker({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const today = lagosToday();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn btn-ghost size-10 p-0" onClick={() => onChange(shift(date, -1))} aria-label="Day before"><ChevronLeft className="size-5" /></button>
      <input type="date" className="field w-auto py-2" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label="Choose a day" />
      <button className="btn btn-ghost size-10 p-0" onClick={() => onChange(shift(date, 1))} aria-label="Day after"><ChevronRight className="size-5" /></button>
      {date !== today && <button className="btn btn-ghost py-2 text-sm" onClick={() => onChange(today)}>Today</button>}
    </div>
  );
}

function JobRow({ job, riders, onChanged }: { job: JobDTO; riders: Board['riders']; onChanged: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const st = JOB_STATUS[job.status];
  const locked = job.status === 'done' || job.status === 'cancelled';

  async function patch(body: object) {
    setSaving(true);
    setErr(null);
    try {
      await api(`/admin/jobs/${job.kind}/${job.id}`, { method: 'PATCH', body });
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-56 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/admin/orders/${job.order.id}`} className="font-mono text-sm font-bold text-teal-700 hover:underline">{job.order.number}</Link>
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', st.cls)}>{st.label}</span>
            {job.status === 'assigned' && job.acceptedAt && <span className="text-xs text-ink-mute">Rider accepted</span>}
          </div>
          <div className="mt-1 font-semibold">{job.order.customer.name}{job.order.customer.phone && <a href={`tel:${job.order.customer.phone}`} className="ml-2 inline-flex items-center gap-1 text-sm font-normal text-teal-700"><Phone className="size-3.5" />{job.order.customer.phone}</a>}</div>
          {job.order.address && <a href={mapsLink(job.order.address, job.order.landmark, job.order.area)} target="_blank" rel="noreferrer" className="mt-0.5 flex gap-1.5 text-sm text-ink-soft hover:text-teal-700"><MapPin className="mt-0.5 size-3.5 shrink-0" />{job.order.address}{job.order.landmark ? ` (landmark: ${job.order.landmark})` : ''}</a>}
          <div className="mt-0.5 text-xs text-ink-mute">Order step: {STATUS_LABEL[job.order.status as OrderStatus] ?? job.order.status}</div>
          {job.note && <div className="mt-1 text-sm text-orange-700">Problem: {job.note}</div>}
          {job.receivedBy && <div className="mt-1 text-sm text-ink-soft">Received by {job.receivedBy}</div>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label><span className="label text-xs">Rider</span>
            <select className="field w-48 py-2" disabled={locked || saving || job.status === 'in_progress'} value={job.rider?.id ?? ''} onChange={(e) => patch({ riderId: e.target.value || null })}>
              <option value="">No rider yet</option>
              {riders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <label><span className="label text-xs">Move to</span>
            <input type="date" className="field w-40 py-2" disabled={locked || saving || job.status === 'in_progress'} value={job.date} onChange={(e) => e.target.value && patch({ date: e.target.value })} />
          </label>
        </div>
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </li>
  );
}

function JobsBoard({ kind }: { kind: 'pickup' | 'delivery' }) {
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || lagosToday();
  const { data, loading, reload } = useApi<Board>(`/admin/jobs?date=${date}`);
  const jobs = data ? (kind === 'pickup' ? data.pickups : data.deliveries) : [];
  const groups = data ? [...data.slots.map((s) => ({ key: s.id, title: `${s.label}, ${to12(s.start)} to ${to12(s.end)}` })), { key: 'none', title: 'Any time' }] : [];
  const waiting = jobs.filter((j) => j.status === 'scheduled').length;

  return (
    <div>
      <PortalHeader
        title={kind === 'pickup' ? 'Pickups' : 'Deliveries'}
        intro={kind === 'pickup' ? 'Collections from customers. Give each one to a rider.' : 'Orders going back to customers. They show here when an order is ready.'}
        actions={<DayPicker date={date} onChange={(d) => setParams({ date: d })} />}
      />
      <p className="-mt-4 mb-6 font-semibold">{pretty(date)}{waiting > 0 && <span className="ml-2 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700">{waiting} without a rider</span>}</p>
      {data && data.riders.length === 0 && <Notice tone="warn" className="mb-4">You have no riders yet. Add one in <Link to="/admin/staff" className="font-semibold underline">Staff</Link>. You can also give jobs to yourself.</Notice>}
      {loading && !data ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : jobs.length === 0 ? (
        <EmptyState title={kind === 'pickup' ? 'No pickups this day' : 'No deliveries this day'} body={kind === 'pickup' ? 'When customers book a pickup for this day, it shows here.' : 'When an order with delivery is ready, it shows here for today.'} />
      ) : (
        <div className="grid gap-6">
          {groups.map((g) => {
            const items = jobs.filter((j) => (j.slot?.id ?? 'none') === g.key);
            if (!items.length) return null;
            return (
              <section key={g.key}>
                <h2 className="mb-2 font-mono text-xs font-bold uppercase tracking-[0.18em] text-ink-mute">{g.title} · {items.length}</h2>
                <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
                  {items.map((j) => <JobRow key={j.id} job={j} riders={data!.riders} onChanged={reload} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminPickups() {
  usePageTitle('Pickups');
  return <JobsBoard kind="pickup" />;
}

export function AdminDeliveries() {
  usePageTitle('Deliveries');
  return <JobsBoard kind="delivery" />;
}

interface Week { from: string; days: { date: string; pickups: number; deliveries: number; done: number; unassigned: number }[] }

export function AdminCalendar() {
  usePageTitle('Calendar');
  const [from, setFrom] = useState(lagosToday());
  const { data, loading } = useApi<Week>(`/admin/jobs/week?from=${from}`);
  const today = lagosToday();
  return (
    <div>
      <PortalHeader
        title="Calendar"
        intro="Pickups and deliveries for the next 7 days."
        actions={
          <div className="flex gap-2">
            <button className="btn btn-ghost size-10 p-0" onClick={() => setFrom(shift(from, -7))} aria-label="Week before"><ChevronLeft className="size-5" /></button>
            {from !== today && <button className="btn btn-ghost py-2 text-sm" onClick={() => setFrom(today)}>This week</button>}
            <button className="btn btn-ghost size-10 p-0" onClick={() => setFrom(shift(from, 7))} aria-label="Week after"><ChevronRight className="size-5" /></button>
          </div>
        }
      />
      {loading && !data ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {data?.days.map((d) => {
            const total = d.pickups + d.deliveries;
            return (
              <div key={d.date} className={cn('rounded-3xl bg-white p-4 ring-1', d.date === today ? 'ring-2 ring-teal-500' : 'ring-line')}>
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-mute">{new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-NG', { weekday: 'short', timeZone: 'UTC' })}</div>
                <div className="font-display text-2xl font-extrabold">{new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</div>
                <div className="mt-3 grid gap-1.5 text-sm">
                  <Link to={`/admin/pickups?date=${d.date}`} className="flex justify-between rounded-xl bg-teal-50 px-3 py-2 font-semibold text-teal-800 hover:bg-teal-100"><span>Pickups</span><span>{d.pickups}</span></Link>
                  <Link to={`/admin/deliveries?date=${d.date}`} className="flex justify-between rounded-xl bg-orange-50 px-3 py-2 font-semibold text-orange-700 hover:bg-orange-100"><span>Deliveries</span><span>{d.deliveries}</span></Link>
                </div>
                <div className="mt-3 text-xs text-ink-mute">
                  {total === 0 ? 'Nothing planned' : <>{d.done} of {total} done{d.unassigned > 0 && <span className="ml-1 font-semibold text-orange-700">· {d.unassigned} need a rider</span>}</>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
