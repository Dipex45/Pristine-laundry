import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Home, MapPin, Star, Trash2 } from 'lucide-react';
import { PortalHeader } from '@/app/layouts/PortalLayout';
import { EmptyState, timeAgo } from '@/components/dashboard';
import { Notice, Spinner } from '@/components/ui';
import { useNotifications } from '@/components/notifications/Bell';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { useApi } from '@/hooks/useApi';
import { api, ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { cn } from '@/lib/cn';

export function CustomerNotifications() {
  usePageTitle('Updates');
  const { items, unread, markRead } = useNotifications();
  // Opening the page counts as reading them.
  useEffect(() => {
    if (unread > 0) void markRead();
  }, [unread, markRead]);
  return (
    <div className="max-w-3xl">
      <PortalHeader title="Updates" intro="Every update about your orders." />
      {items.length === 0 ? <EmptyState title="No updates yet" body="When something happens with your order, we will tell you here." /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {items.map((n) => (
            <li key={n.id}>
              <Link to={n.link ?? '#'} className="flex gap-3 px-5 py-4 hover:bg-suds">
                <span className={cn('mt-2 size-2 shrink-0 rounded-full', n.readAt ? 'bg-line' : 'bg-orange-400')} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{n.title}</span>
                  <span className="block text-ink-soft">{n.body}</span>
                </span>
                <span className="shrink-0 text-sm text-ink-mute">{timeAgo(n.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-ink-mute">We also send these to your email when email updates are switched on.</p>
    </div>
  );
}

export interface SavedAddress { id: string; label: string; line: string; landmark: string | null; areaId: string | null; isDefault: boolean }

export function AddressForm({ onSaved, onCancel }: { onSaved: (a: SavedAddress) => void; onCancel?: () => void }) {
  const { settings } = useBusiness();
  const [f, setF] = useState({ label: 'Home', line: '', landmark: '', areaId: settings.areas.find((a) => a.active)?.id ?? '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onSaved(await api<SavedAddress>('/addresses', { body: { ...f, landmark: f.landmark || null, areaId: f.areaId || null } }));
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="rounded-3xl bg-white p-6 ring-1 ring-line">
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Name</span>
          <select className="field" value={['Home', 'Office', 'School'].includes(f.label) ? f.label : 'Other'} onChange={(e) => setF({ ...f, label: e.target.value === 'Other' ? '' : e.target.value })}>
            <option>Home</option><option>Office</option><option>School</option><option>Other</option>
          </select>
        </label>
        {!['Home', 'Office', 'School'].includes(f.label) && <label><span className="label">Call it</span><input className="field" required value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="For example: Mum's house" /></label>}
        <label className="sm:col-span-2"><span className="label">Address</span><input className="field" required minLength={5} value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} placeholder="House number, street" /></label>
        <label><span className="label">Nearest landmark <span className="font-normal text-ink-mute">(optional)</span></span><input className="field" value={f.landmark} onChange={(e) => setF({ ...f, landmark: e.target.value })} /></label>
        <label><span className="label">Area</span>
          <select className="field" value={f.areaId} onChange={(e) => setF({ ...f, areaId: e.target.value })}>
            {settings.areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            <option value="">My area is not listed</option>
          </select>
        </label>
      </div>
      <div className="mt-5 flex gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}Save address</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </form>
  );
}

export function CustomerAddresses() {
  usePageTitle('My addresses');
  const { settings } = useBusiness();
  const { data, setData, loading } = useApi<SavedAddress[]>('/addresses');
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = data ?? [];

  async function makeDefault(a: SavedAddress) {
    try {
      await api(`/addresses/${a.id}`, { method: 'PATCH', body: { isDefault: true } });
      setData(list.map((x) => ({ ...x, isDefault: x.id === a.id })));
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save.'); }
  }
  async function remove(a: SavedAddress) {
    if (!confirm(`Delete "${a.label}"?`)) return;
    try {
      await api(`/addresses/${a.id}`, { method: 'DELETE' });
      setData(list.filter((x) => x.id !== a.id));
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not delete.'); }
  }

  return (
    <div className="max-w-3xl">
      <PortalHeader title="My addresses" intro="Save your addresses so booking a pickup is quicker." actions={!adding && list.length < 10 && <button className="btn btn-primary" onClick={() => setAdding(true)}>Add address</button>} />
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}
      {adding && <div className="mb-6"><AddressForm onSaved={(a) => { setData([...list.map((x) => (a.isDefault ? { ...x, isDefault: false } : x)), a]); setAdding(false); }} onCancel={() => setAdding(false)} /></div>}
      {loading ? <div className="h-40 animate-pulse rounded-3xl bg-white" /> : list.length === 0 && !adding ? (
        <EmptyState title="No saved addresses" body="Add your home or office. Next time you book, just pick it." />
      ) : (
        <ul className="grid gap-3">
          {list.map((a) => (
            <li key={a.id} className={cn('flex flex-wrap items-start gap-4 rounded-3xl bg-white p-5 ring-1', a.isDefault ? 'ring-teal-300' : 'ring-line')}>
              <span className="grid size-11 place-items-center rounded-2xl bg-suds text-teal-700">{a.label === 'Home' ? <Home className="size-5" /> : <MapPin className="size-5" />}</span>
              <div className="min-w-48 flex-1">
                <div className="font-semibold">{a.label}{a.isDefault && <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">Main address</span>}</div>
                <div className="text-ink-soft">{a.line}</div>
                {a.landmark && <div className="text-sm text-ink-mute">Landmark: {a.landmark}</div>}
                <div className="text-sm text-ink-mute">{settings.areas.find((x) => x.id === a.areaId)?.name ?? 'Area not listed'}</div>
              </div>
              <div className="flex gap-2">
                {!a.isDefault && <button className="btn btn-ghost py-2 text-sm" onClick={() => makeDefault(a)}><Star className="size-4" />Make main</button>}
                <button className="btn btn-ghost size-10 p-0 text-red-700" onClick={() => remove(a)} aria-label={`Delete ${a.label}`}><Trash2 className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
