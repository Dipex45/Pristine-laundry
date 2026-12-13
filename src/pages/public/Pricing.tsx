import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PRICING_UNIT_LABEL } from '@shared/catalog';
import { formatNaira } from '@shared/money';
import { CareSymbol } from '@/components/brand/CareSymbol';
import { Container, PageHero, SectionHeading } from '@/components/ui';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { usePageTitle } from '@/lib/usePageTitle';

function Row({ label, sub, value }: { label: string; sub?: string; value: string }) {
  return (
    <div className="flex items-baseline gap-3 py-3.5">
      <div className="min-w-0">
        <div className="font-mono text-[15px] font-bold uppercase tracking-wide text-[#f6b878]">{label}</div>
        {sub && <div className="mt-0.5 text-[13px] text-teal-300">{sub}</div>}
      </div>
      <span aria-hidden className="mb-1 flex-1 border-b border-dotted border-teal-700" />
      <div className="lcd-text shrink-0 text-right text-[15px] font-bold">{value}</div>
    </div>
  );
}

export default function PricingPage() {
  usePageTitle('Prices');
  const { services, settings } = useBusiness();
  const p = settings.pricing;
  const anyPrice = services.some((s) => s.unitPriceKobo !== null);
  const express = p.express.surcharge
    ? p.express.surcharge.type === 'percent'
      ? `+${p.express.surcharge.basisPoints / 100}%`
      : `+${formatNaira(p.express.surcharge.amountKobo)}`
    : 'ASK US';

  return (
    <>
      <PageHero eyebrow="Prices" title="Clear prices. No hidden charges." intro="Everyday clothes are priced by weight. Special clothes are priced per piece. Home items are priced per item. You always see the price before you book." />
      <Container className="grid gap-12 py-16 sm:py-20 lg:grid-cols-[1.15fr_0.85fr]">
        {/* The price board, styled like the display on a laundromat wall */}
        <div className="lcd rounded-[32px] p-6 sm:p-9">
          <div className="flex items-center justify-between border-b border-teal-800 pb-4">
            <span className="lcd-text text-sm font-bold tracking-[0.3em]">PRICE BOARD</span>
            <span className="lcd-dim text-xs">NGN ₦</span>
          </div>
          <div className="divide-y divide-teal-900">
            {services.map((s) => (
              <Row key={s.id} label={s.name} sub={`${PRICING_UNIT_LABEL[s.pricingMethod].per}${s.minQuantity ? ` · min ${s.minQuantity}` : ''}`} value={s.unitPriceKobo === null ? 'ON REQUEST' : formatNaira(s.unitPriceKobo)} />
            ))}
            <Row label="Express laundry" sub="extra charge to get it faster" value={express} />
            <Row label="Pickup" sub="within our area" value={p.pickupFeeKobo === null ? 'ASK US' : p.pickupFeeKobo === 0 ? 'FREE' : formatNaira(p.pickupFeeKobo)} />
            <Row label="Delivery" sub="back to your door" value={p.deliveryFeeKobo === null ? 'ASK US' : p.deliveryFeeKobo === 0 ? 'FREE' : formatNaira(p.deliveryFeeKobo)} />
          </div>
          {!anyPrice && <p className="mt-5 rounded-2xl bg-white/5 px-4 py-3 text-sm text-teal-200">Our full price list is coming soon. You can still book now. We will tell you the exact price after we weigh your clothes, and you pay nothing until you agree.</p>}
        </div>

        <div>
          <SectionHeading eyebrow="How we work out your price" title="Simple and clear." />
          <ol className="mt-8 grid gap-4">
            {[
              { k: 'wash' as const, t: 'Your clothes', d: 'The cost by weight (per kg), plus the cost per piece or per item.' },
              { k: 'express' as const, t: 'Extras', d: 'Pickup, delivery and Express, if you choose them.' },
              { k: 'hang' as const, t: 'Discounts', d: 'Promo codes and rewards come off before you pay.' },
              { k: 'iron' as const, t: 'Final price', d: 'We weigh and count your clothes. If the price changes, we ask you first.' },
            ].map((x, i) => (
              <li key={x.t} className="flex gap-4 rounded-3xl bg-suds p-5 ring-1 ring-teal-100">
                <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-teal-700 shadow-soft">
                  <CareSymbol kind={x.k} className="size-6" />
                  <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-orange-400 font-mono text-[10px] font-bold text-teal-950">{i + 1}</span>
                </span>
                <div>
                  <div className="font-display text-lg font-bold">{x.t}</div>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{x.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <Link to="/book" className="btn btn-primary mt-8 px-7 py-4 text-base">See your price <ArrowRight className="size-5" /></Link>
        </div>
      </Container>
      <section className="bg-linen py-16">
        <Container className="grid gap-6 md:grid-cols-3">
          {[
            ['Monthly plans', 'Pay once a month for your laundry and get faster service.'],
            ['For businesses', 'Hotels, salons, restaurants and offices can book in bulk and get one bill.'],
            ['Rewards', 'Earn points when you use us, and get rewarded when you bring a friend.'],
          ].map(([t, d]) => (
            <div key={t} className="rounded-[28px] bg-white p-7 ring-1 ring-orange-100">
              <span className="rounded-full bg-orange-100 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-orange-700">Coming soon</span>
              <h3 className="mt-4 text-xl font-bold">{t}</h3>
              <p className="mt-2 text-ink-soft">{d}</p>
            </div>
          ))}
        </Container>
      </section>
    </>
  );
}
