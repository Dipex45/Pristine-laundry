import { useEffect, useState, type ComponentType } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LogOut, Menu, Plus, X } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { NotificationBell } from '@/components/notifications/Bell';
import { useAuth } from '@/app/providers/AuthProvider';
import { ROLE_LABEL, type Role } from '@shared/roles';
import { cn } from '@/lib/cn';

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}
export interface NavGroup {
  title?: string;
  items: NavItem[];
}

function Sidebar({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Portal" className="grid gap-6">
      {groups.map((g, i) => (
        <div key={g.title ?? i}>
          {g.title && <div className="mb-2 px-3 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-ink-mute">{g.title}</div>}
          <ul className="grid gap-0.5">
            {g.items.map((it) => (
              <li key={it.to}>
                <NavLink
                  to={it.to}
                  end={it.to.endsWith('dashboard') || it.to === '/staff'}
                  onClick={onNavigate}
                  className={({ isActive }) => cn('group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-semibold transition', isActive ? 'bg-teal-50 text-teal-800' : 'text-ink-soft hover:bg-suds hover:text-ink')}
                >
                  {({ isActive }) => (
                    <>
                      <it.icon className={cn('size-[18px]', isActive ? 'text-teal-700' : 'text-ink-mute group-hover:text-teal-700')} />
                      <span className="flex-1">{it.label}</span>
                      <span className={cn('size-2 rounded-full transition', isActive ? 'bg-orange-400 shadow-[0_0_8px_rgb(233_149_72/0.8)]' : 'bg-transparent')} />
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function PortalLayout({ groups, area, allow, cta }: { groups: NavGroup[]; area: string; allow: (roles: Role[]) => boolean; cta?: { to: string; label: string } }) {
  const { user, loading, logout } = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  if (loading) return <div className="grid min-h-dvh place-items-center"><span className="size-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!allow(user.roles)) return <Navigate to="/" replace />;

  const isCustomer = user.roles.every((r) => r === 'customer' || r === 'corporate_customer');
  const notifHref = isCustomer ? '/customer/notifications' : undefined;
  const userCard = (
    <div className="rounded-3xl bg-suds p-3 ring-1 ring-teal-100">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-teal-700 font-display font-bold text-white">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{user.name}</div>
          <div className="truncate text-xs text-ink-mute">{ROLE_LABEL[user.roles[0]]}</div>
        </div>
        <button type="button" onClick={() => void logout()} className="grid size-9 place-items-center rounded-full text-ink-mute hover:bg-white hover:text-ink" aria-label="Sign out"><LogOut className="size-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f7faf9] lg:grid lg:grid-cols-[272px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-line bg-white px-4 py-5 lg:flex">
        <div className="flex items-center justify-between px-1"><Logo /><NotificationBell align="left" seeAllHref={notifHref} /></div>
        <div className="px-1 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-teal-700">{area}</div>
        {cta && <Link to={cta.to} className="btn btn-primary"><Plus className="size-4" />{cta.label}</Link>}
        <div className="flex-1"><Sidebar groups={groups} /></div>
        {userCard}
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
        <Logo compact />
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-teal-700">{area}</span>
        <div className="flex items-center gap-2">
          <NotificationBell seeAllHref={notifHref} />
          <button type="button" className="btn btn-ghost size-10 p-0" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="size-5" /></button>
        </div>
      </header>
      <div className={cn('fixed inset-0 z-50 lg:hidden', open ? '' : 'pointer-events-none')} aria-hidden={!open}>
        <div className={cn('absolute inset-0 bg-teal-950/40 transition-opacity', open ? 'opacity-100' : 'opacity-0')} onClick={() => setOpen(false)} />
        <div className={cn('absolute inset-y-0 left-0 flex w-[86%] max-w-xs flex-col gap-5 overflow-y-auto bg-white p-4 transition-transform', open ? 'translate-x-0' : '-translate-x-full')}>
          <div className="flex items-center justify-between"><Logo /><button type="button" className="btn btn-ghost size-10 p-0" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button></div>
          {cta && <Link to={cta.to} className="btn btn-primary"><Plus className="size-4" />{cta.label}</Link>}
          <div className="flex-1"><Sidebar groups={groups} onNavigate={() => setOpen(false)} /></div>
          {userCard}
        </div>
      </div>

      <main id="main" className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}

export function PortalHeader({ title, intro, actions }: { title: string; intro?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
        {intro && <p className="mt-1.5 max-w-2xl text-ink-soft">{intro}</p>}
      </div>
      {actions}
    </div>
  );
}
