import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell as BellIcon } from 'lucide-react';
import { api } from '@/services/api';
import { timeAgo } from '@/components/dashboard';
import { cn } from '@/lib/cn';

export interface NotificationItem { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }

/** Latest updates for whoever is signed in. Checks again every minute. */
export function useNotifications() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const load = useCallback(() => {
    api<{ items: NotificationItem[]; unread: number }>('/notifications')
      .then((r) => { setItems(r.items); setUnread(r.unread); })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);
  const markRead = useCallback(async (ids?: string[]) => {
    await api('/notifications/read', { body: ids ? { ids } : {} }).catch(() => undefined);
    setItems((l) => l.map((n) => (!ids || ids.includes(n.id) ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));
    setUnread((u) => (ids ? Math.max(0, u - ids.length) : 0));
  }, []);
  return { items, unread, markRead, reload: load };
}

export function NotificationBell({ className, seeAllHref, align = 'right' }: { className?: string; seeAllHref?: string; align?: 'left' | 'right' }) {
  const { items, unread, markRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button type="button" className="btn btn-ghost relative size-10 p-0" onClick={() => setOpen(!open)} aria-label={unread ? `Updates, ${unread} new` : 'Updates'} aria-expanded={open}>
        <BellIcon className="size-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-orange-400 px-1 text-[11px] font-bold text-teal-950">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className={cn('absolute z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-line', align === 'right' ? 'right-0' : 'left-0')}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-display font-bold">Updates</span>
            {unread > 0 && <button className="text-sm font-semibold text-teal-700 hover:underline" onClick={() => markRead()}>Mark all as read</button>}
          </div>
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-mute">No updates yet.</li>}
            {items.slice(0, 12).map((n) => {
              const inner = (
                <>
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-orange-400')} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{n.title}</span>
                    <span className="block text-sm text-ink-soft">{n.body}</span>
                    <span className="mt-0.5 block text-xs text-ink-mute">{timeAgo(n.createdAt)}</span>
                  </span>
                </>
              );
              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link to={n.link} onClick={() => { setOpen(false); if (!n.readAt) void markRead([n.id]); }} className="flex gap-3 px-4 py-3 hover:bg-suds">{inner}</Link>
                  ) : (
                    <div className="flex gap-3 px-4 py-3">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {seeAllHref && <Link to={seeAllHref} onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-teal-700 hover:bg-suds">See all updates</Link>}
        </div>
      )}
    </div>
  );
}
