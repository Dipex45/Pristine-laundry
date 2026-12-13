import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Clock } from 'lucide-react';
import type { Service } from '@shared/catalog';
import { PRICING_UNIT_LABEL } from '@shared/catalog';
import { formatNaira } from '@shared/money';
import { CareSymbol } from '@/components/brand/CareSymbol';
import { Bubbles } from '@/components/brand/Bubbles';
import { MaskLine, Reveal } from '@/components/motion/Reveal';
import { cn } from '@/lib/cn';

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6', className)}>{children}</div>;
}

export function SectionHeading({ eyebrow, title, intro, align = 'left', className }: { eyebrow: string; title: ReactNode; intro?: ReactNode; align?: 'left' | 'center'; className?: string }) {
  return (
    <div className={cn(align === 'center' && 'mx-auto text-center', 'max-w-2xl', className)}>
      <Reveal y={10}><span className="eyebrow"><span className="size-1.5 rounded-full bg-orange-400" />{eyebrow}</span></Reveal>
      <Reveal delay={0.06}><h2 className="mt-3 text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05]">{title}</h2></Reveal>
      {intro && <Reveal delay={0.14}><p className="mt-4 text-lg leading-relaxed text-ink-soft">{intro}</p></Reveal>}
    </div>
  );
}

/** Inner-page header: a pale "suds" band with slow rings, like ripples on water. */
export function PageHero({ eyebrow, title, intro, children }: { eyebrow: string; title: ReactNode; intro?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-suds">
      <Bubbles count={6} seed={3} />
      <div aria-hidden className="absolute -right-24 -top-24 size-[420px] animate-[ring-in_1.6s_var(--ease-out-soft)_both] rounded-full border-[28px] border-white/80 sm:-right-10" />
      <div aria-hidden className="absolute -right-6 top-16 size-[260px] animate-[ring-in_1.8s_.15s_var(--ease-out-soft)_both] rounded-full border border-teal-200 sm:right-24" />
      <Container className="relative py-16 sm:py-20">
        <Reveal y={8}><span className="eyebrow"><span className="size-1.5 rounded-full bg-orange-400" />{eyebrow}</span></Reveal>
        <h1 className="mt-3 max-w-3xl text-[clamp(2.4rem,6vw,4.2rem)] font-extrabold leading-[1.02]"><MaskLine delay={0.05}>{title}</MaskLine></h1>
        {intro && <Reveal delay={0.25}><p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">{intro}</p></Reveal>}
        {children}
      </Container>
    </section>
  );
}

export function priceLabel(s: Service) {
  return s.unitPriceKobo === null ? 'Price on request' : `${formatNaira(s.unitPriceKobo)} ${PRICING_UNIT_LABEL[s.pricingMethod].per}`;
}

export function turnaroundLabel(h: number | null) {
  if (h === null) return 'We will tell you when it will be ready';
  if (h < 24) return `Ready in ${h} hours`;
  const d = Math.round(h / 24);
  return `Ready in ${d} day${d > 1 ? 's' : ''}`;
}

/** A service drawn as a garment care tag: punched hole, stitched edge, care symbols. */
export function ServiceTag({ service, index = 0 }: { service: Service; index?: number }) {
  return (
    <Link
      to={`/services/${service.slug}`}
      className="care-tag group block h-full px-6 pb-6 pt-10 transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--ease-out-soft)] hover:-translate-y-1 hover:shadow-[0_1px_0_rgb(15_58_55/0.04),0_28px_44px_-24px_rgb(15_58_55/0.45)]"
      data-index={index}
    >
      <span className="care-tag-hole" />
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-mute">{service.category}</span>
        <span className="flex gap-1 text-teal-700">
          {service.symbols.map((s) => <CareSymbol key={s} kind={s} className="size-6" />)}
        </span>
      </div>
      <h3 className="mt-4 text-2xl font-bold">{service.name}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{service.summary}</p>
      <div className="mt-5 flex items-end justify-between gap-3 border-t border-dashed border-line pt-4">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-ink-mute">Priced {PRICING_UNIT_LABEL[service.pricingMethod].per}</div>
          <div className="mt-1 font-display text-lg font-bold text-teal-800">{service.unitPriceKobo === null ? 'Price after we weigh' : formatNaira(service.unitPriceKobo)}</div>
        </div>
        <span className="grid size-10 place-items-center rounded-full bg-teal-50 text-teal-700 transition-colors duration-500 group-hover:bg-teal-700 group-hover:text-white">
          <ArrowRight className="size-4 transition-transform duration-500 [transition-timing-function:var(--ease-out-soft)] group-hover:translate-x-0.5" />
        </span>
      </div>
      {service.expressAvailable && (
        <span className="absolute -right-2 top-6 rotate-6 rounded-md bg-orange-400 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-teal-950 shadow">Express</span>
      )}
    </Link>
  );
}

export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      {items.map((it, i) => (
        <div key={it.q}>
          <h3>
            <button type="button" className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-display text-lg font-bold" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              {it.q}
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full bg-suds text-teal-700 transition-[transform,background-color,color] duration-500 [transition-timing-function:var(--ease-out-soft)]', open === i && 'rotate-180 bg-teal-700 text-white')}>
                <ChevronDown className="size-4" />
              </span>
            </button>
          </h3>
          <div className={cn('grid transition-[grid-template-rows] duration-500 [transition-timing-function:var(--ease-out-soft)]', open === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
            <div className="overflow-hidden">
              <p className={cn('px-6 pb-6 text-[16px] leading-relaxed text-ink-soft transition-opacity duration-500', open === i ? 'opacity-100 delay-100' : 'opacity-0')}>{it.a}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Notice({ children, tone = 'info', className }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' | 'success'; className?: string }) {
  const tones = {
    info: 'bg-teal-50 text-teal-900 ring-teal-100',
    warn: 'bg-orange-50 text-orange-700 ring-orange-100',
    error: 'bg-red-50 text-red-800 ring-red-100',
    success: 'bg-teal-50 text-teal-900 ring-teal-200',
  };
  return <div role={tone === 'error' ? 'alert' : undefined} className={cn('rounded-2xl px-4 py-3 text-sm ring-1', tones[tone], className)}>{children}</div>;
}

export function TurnaroundChip({ hours }: { hours: number | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-suds px-3 py-1 text-sm font-semibold text-teal-800 ring-1 ring-teal-100">
      <Clock className="size-3.5" />
      {turnaroundLabel(hours)}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent', className)} />;
}
