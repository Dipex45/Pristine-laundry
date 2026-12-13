import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Instagram, Mail, MapPin, Menu, MessageCircle, Phone, X } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Bubbles } from '@/components/brand/Bubbles';
import { NAV } from '@/content/site';
import { useAuth, homeFor } from '@/app/providers/AuthProvider';
import { useBusiness, whatsappLink } from '@/app/providers/BusinessProvider';
import { hoursConfigured } from '@/lib/hours';
import { cn } from '@/lib/cn';

function Header() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
  }, [open]);

  return (
    <>
    <header className={cn('sticky top-0 z-40 bg-white/95 backdrop-blur transition-shadow duration-500', scrolled && 'shadow-[0_1px_0_var(--color-line),0_12px_24px_-20px_rgb(15_58_55/0.4)]')}>
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('relative rounded-full px-3.5 py-2 text-[15px] font-semibold transition-colors', isActive ? 'text-teal-700' : 'text-ink-soft hover:text-ink')}>
              {({ isActive }) => (
                <>
                  {n.label}
                  {isActive && <span className="absolute inset-x-3.5 -bottom-0.5 h-[3px] rounded-full bg-orange-400" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <Link to={homeFor(user)} className="btn btn-ghost py-2.5">My account</Link>
          ) : (
            <Link to="/login" className="btn btn-ghost py-2.5">Sign in</Link>
          )}
          <Link to="/book" className="btn btn-primary py-2.5">Book a service</Link>
        </div>
        <button type="button" className="btn btn-ghost size-11 p-0 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
          <Menu className="size-5" />
        </button>
      </div>
    </header>

      {/* Mobile menu sheet. It lives outside the header: the header's backdrop blur would
          otherwise trap this fixed layer inside it. */}
      <div className={cn('fixed inset-0 z-50 lg:hidden', open ? 'visible' : 'invisible delay-500')} aria-hidden={!open}>
        <div className={cn('absolute inset-0 bg-teal-950/40 backdrop-blur-[2px] transition-opacity duration-500', open ? 'opacity-100' : 'opacity-0')} onClick={() => setOpen(false)} />
        <div className={cn('absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[32px] bg-white px-5 pb-8 pt-4 shadow-2xl transition-transform duration-500 [transition-timing-function:var(--ease-out-soft)]', open ? 'translate-y-0' : 'translate-y-full')}>
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line" />
          <div className="flex items-center justify-between">
            <Logo />
            <button type="button" className="btn btn-ghost size-11 p-0" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
          </div>
          <nav aria-label="Mobile" className="mt-6 grid gap-1">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('rounded-2xl px-4 py-3.5 font-display text-xl font-bold', isActive ? 'bg-teal-50 text-teal-800' : 'text-ink')}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-6 grid gap-2">
            <Link to="/book" className="btn btn-primary w-full py-3.5">Book a laundry service</Link>
            <Link to={user ? homeFor(user) : '/login'} className="btn btn-ghost w-full py-3.5">{user ? 'My account' : 'Sign in'}</Link>
          </div>
        </div>
      </div>
    </>
  );
}

function Footer() {
  const { settings } = useBusiness();
  const branch = settings.branches[0];
  const wa = whatsappLink(settings.whatsapp);
  return (
    <footer className="relative overflow-hidden bg-teal-950 text-teal-100">
      <Bubbles count={6} seed={7} className="opacity-25" />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo light />
          <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-teal-200">Washing, ironing and dry cleaning in Oja Ife. We pick up from your house, or you bring your clothes to our shop.</p>
          <Link to="/book" className="btn btn-accent mt-6">Book a laundry service</Link>
        </div>
        <div>
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-orange-300">Services</h2>
          <ul className="mt-4 grid gap-2.5 text-[15px]">
            {['regular-washing', 'washing-and-ironing', 'dry-cleaning', 'ironing', 'bedding', 'household-laundry'].map((slug) => (
              <li key={slug}><Link to={`/services/${slug}`} className="hover:text-white">{slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace('and ironing', '& ironing')}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-orange-300">Pristine</h2>
          <ul className="mt-4 grid gap-2.5 text-[15px]">
            <li><Link to="/about" className="hover:text-white">About us</Link></li>
            <li><Link to="/how-it-works" className="hover:text-white">How it works</Link></li>
            <li><Link to="/pricing" className="hover:text-white">Pricing</Link></li>
            <li><Link to="/faq" className="hover:text-white">FAQ</Link></li>
            <li><Link to="/privacy" className="hover:text-white">Privacy policy</Link></li>
            <li><Link to="/terms" className="hover:text-white">Terms</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-orange-300">Find us</h2>
          <ul className="mt-4 grid gap-3 text-[15px]">
            <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-orange-300" />{branch.address}, {branch.city}, {branch.state}</li>
            {settings.phone && <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-orange-300" /><a href={`tel:${settings.phone}`} className="hover:text-white">{settings.phone}</a></li>}
            {wa && <li className="flex gap-2.5"><MessageCircle className="mt-0.5 size-4 shrink-0 text-orange-300" /><a href={wa} className="hover:text-white">Chat on WhatsApp</a></li>}
            {settings.email && <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-orange-300" /><a href={`mailto:${settings.email}`} className="hover:text-white">{settings.email}</a></li>}
            {settings.instagram && <li className="flex gap-2.5"><Instagram className="mt-0.5 size-4 shrink-0 text-orange-300" />{settings.instagram}</li>}
            {!settings.phone && !settings.whatsapp && !settings.email && <li className="text-teal-300">Phone and WhatsApp coming soon.</li>}
            {!hoursConfigured(settings.openingHours) && <li className="text-teal-300">Opening hours coming soon.</li>}
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-[13px] text-teal-300 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} Pristine Laundry. All rights reserved.</span>
          <span className="font-mono uppercase tracking-wider">Wash · Care · Freshness · Convenience</span>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  const loc = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [loc.pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:shadow">Skip to content</a>
      <Header />
      <main id="main" key={loc.pathname} className="flex-1 animate-[page-in_.6s_cubic-bezier(.22,1,.36,1)_both]">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
