import { useEffect, useRef, useState } from 'react';
import { Bike, Check, MapPin, Navigation, Phone, Play, Truck, TriangleAlert } from 'lucide-react';
import { formatNaira } from '@shared/money';
import { PortalHeader } from '@/app/layouts/PortalLayout';
import { EmptyState } from '@/components/dashboard';
import { Notice, Spinner } from '@/components/ui';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { cn } from '@/lib/cn';
import { JOB_STATUS, mapsLink, to12, type JobDTO } from '@/features/logistics/types';

/**
 * While a trip is going on, send the rider's location every ~20 seconds. Stops as soon as
 * no trip is active. The browser asks the rider for permission first.
 */
function useShareLocation(active: JobDTO | undefined) {
  const [state, setState] = useState<'off' | 'on' | 'denied' | 'unavailable'>('off');
  const lastSent = useRef(0);
  useEffect(() => {
    if (!active) { setState('off'); return; }
    if (!('geolocation' in navigator)) { setState('unavailable'); return; }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setState('on');
        if (Date.now() - lastSent.current < 20_000) return;
        lastSent.current = Date.now();
        void api('/tracking/location', { body: { kind: active.kind, jobId: active.id, lat: pos.coords.latitude, lng: pos.coords.longitude } }).catch(() => undefined);
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);
  return state;
}

function JobCard({ job, onDone }: { job: JobDTO; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [receiver, setReceiver] = useState('');
  const isPickup = job.kind === 'pickup';
  const Icon = isPickup ? Bike : Truck;
  const st = JOB_STATUS[job.status];

  async function act(action: 'accept' | 'start' | 'done' | 'problem', body?: object) {
    setBusy(action);
    setErr(null);
    try {
      const r = await api<{ message: string }>(`/staff/jobs/${job.kind}/${job.id}/${action}`, { body: body ?? {} });
      onDone(r.message);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className={cn('rounded-3xl bg-white p-5 ring-1', job.status === 'in_progress' ? 'ring-2 ring-orange-400' : 'ring-line', job.status === 'done' && 'opacity-70')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={cn('grid size-11 place-items-center rounded-2xl', isPickup ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-orange-600')}><Icon className="size-5" /></span>
          <div>
            <div className="font-display text-lg font-bold">{isPickup ? 'Pick up' : 'Deliver'} · {job.order.number}</div>
            <div className="text-sm text-ink-soft">{job.slot ? `${job.slot.label}, ${to12(job.slot.start)} to ${to12(job.slot.end)}` : 'Any time today'}</div>
          </div>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', st.cls)}>{st.label}</span>
      </div>

      <div className="mt-4 grid gap-2 rounded-2xl bg-suds p-4">
        <div className="font-semibold">{job.order.customer.name}</div>
        <div className="flex gap-2 text-[15px]"><MapPin className="mt-0.5 size-4 shrink-0 text-teal-700" /><span>{job.order.address ?? 'At the shop'}{job.order.landmark && <span className="block text-ink-soft">Landmark: {job.order.landmark}</span>}{job.order.area && <span className="block text-sm text-ink-mute">{job.order.area}</span>}</span></div>
        {job.order.instructions && <div className="text-sm text-ink-soft">Note: {job.order.instructions}</div>}
        {!isPickup && job.order.balanceKobo !== null && job.order.balanceKobo > 0 && <div className="rounded-xl bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-700">Collect {formatNaira(job.order.balanceKobo)} cash from the customer</div>}
        {job.note && <div className="text-sm text-orange-700">Last problem: {job.note}</div>}
        <div className="mt-1 flex flex-wrap gap-2">
          {job.order.customer.phone && <a href={`tel:${job.order.customer.phone}`} className="btn btn-ghost py-2 text-sm"><Phone className="size-4" />Call</a>}
          {job.order.address && <a href={mapsLink(job.order.address, job.order.landmark, job.order.area)} target="_blank" rel="noreferrer" className="btn btn-ghost py-2 text-sm"><Navigation className="size-4" />Directions</a>}
        </div>
      </div>

      {job.status !== 'done' && (
        <div className="mt-4 grid gap-2">
          {job.status === 'assigned' && !job.acceptedAt && <button className="btn btn-ghost w-full" disabled={!!busy} onClick={() => act('accept')}>{busy === 'accept' ? <Spinner /> : <Check className="size-4" />}Accept job</button>}
          {job.status === 'assigned' && <button className="btn btn-primary w-full py-3.5" disabled={!!busy} onClick={() => act('start')}>{busy === 'start' ? <Spinner /> : <Play className="size-4" />}Start trip</button>}
          {job.status === 'in_progress' && isPickup && <button className="btn btn-accent w-full py-3.5" disabled={!!busy} onClick={() => confirm('Have you picked up the clothes?') && act('done')}>{busy === 'done' ? <Spinner /> : <Check className="size-4" />}I have picked up the clothes</button>}
          {job.status === 'in_progress' && !isPickup && (
            <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void act('done', { receivedBy: receiver }); }}>
              <label><span className="label text-sm">Who received the clothes?</span><input className="field" required minLength={2} value={receiver} onChange={(e) => setReceiver(e.target.value)} placeholder="Their name" /></label>
              <button className="btn btn-accent w-full py-3.5" disabled={!!busy}>{busy === 'done' ? <Spinner /> : <Check className="size-4" />}Delivered</button>
            </form>
          )}
          {(job.status === 'in_progress' || job.status === 'assigned') && <button className="btn btn-ghost w-full text-red-700" disabled={!!busy} onClick={() => { const note = prompt('What happened? For example: customer not at home.'); if (note) void act('problem', { note }); }}><TriangleAlert className="size-4" />There is a problem</button>}
        </div>
      )}
      {job.status === 'done' && job.receivedBy && <p className="mt-3 text-sm text-ink-soft">Received by {job.receivedBy}</p>}
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </article>
  );
}

export function StaffJobs() {
  usePageTitle('My jobs');
  const { data, loading, error, reload } = useApi<JobDTO[]>('/staff/jobs');
  const [msg, setMsg] = useState<string | null>(null);
  const jobs = data ?? [];
  const active = jobs.find((j) => j.status === 'in_progress');
  const sharing = useShareLocation(active);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());

  // Refresh every minute so new jobs show up without reloading.
  useEffect(() => {
    const t = setInterval(reload, 60_000);
    return () => clearInterval(t);
  }, [reload]);

  const open = jobs.filter((j) => j.status !== 'done');
  const groups = [
    { title: 'Today', items: open.filter((j) => j.date <= today) },
    { title: 'Coming up', items: open.filter((j) => j.date > today) },
    { title: 'Done today', items: jobs.filter((j) => j.status === 'done') },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <PortalHeader title="My jobs" intro="Pickups and deliveries given to you." />
      {active && (
        <Notice tone={sharing === 'on' ? 'success' : 'warn'} className="mb-4">
          {sharing === 'on' && 'You are on a trip. Your location is shared with the customer until you finish.'}
          {sharing === 'denied' && 'Please allow location for this site, so the customer can see you are on the way.'}
          {sharing === 'unavailable' && 'We cannot get your location. Check that location (GPS) is on.'}
          {sharing === 'off' && 'Getting your location...'}
        </Notice>
      )}
      {msg && <Notice tone="success" className="mb-4">{msg}</Notice>}
      {error && <Notice tone="error" className="mb-4">{error}</Notice>}
      {loading && !data ? <div className="h-64 animate-pulse rounded-3xl bg-white" /> : jobs.length === 0 ? (
        <EmptyState title="No jobs right now" body="When the shop gives you a pickup or delivery, it will show here." />
      ) : (
        <div className="grid gap-8">
          {groups.filter((g) => g.items.length).map((g) => (
            <section key={g.title}>
              <h2 className="mb-3 font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink-mute">{g.title} · {g.items.length}</h2>
              <div className="grid gap-4">
                {g.items.map((j) => <JobCard key={j.kind + j.id} job={j} onDone={(m) => { setMsg(m); reload(); }} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
