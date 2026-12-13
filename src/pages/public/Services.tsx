import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { PRICING_UNIT_LABEL } from '@shared/catalog';
import { formatNaira } from '@shared/money';
import { CareSymbol } from '@/components/brand/CareSymbol';
import { Porthole } from '@/components/brand/Porthole';
import { Container, PageHero, ServiceTag, TurnaroundChip } from '@/components/ui';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { usePageTitle } from '@/lib/usePageTitle';
import NotFound from './NotFound';

export function ServicesPage() {
  usePageTitle('Laundry services');
  const { services } = useBusiness();
  const groups = [...new Set(services.map((s) => s.category))];
  return (
    <>
      <PageHero eyebrow="Services" title="Our services." intro="From everyday washing to dry cleaning. Choose one service, or put several in one booking." />
      <Container className="py-16 sm:py-20">
        {groups.map((g) => (
          <section key={g} className="mb-16 last:mb-0">
            <h2 className="mb-8 flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink-mute">
              <span className="h-px w-8 bg-orange-400" />{g}
            </h2>
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {services.filter((s) => s.category === g).map((s, i) => <ServiceTag key={s.id} service={s} index={i} />)}
            </div>
          </section>
        ))}
        <div className="mt-6 rounded-[28px] bg-linen p-8 ring-1 ring-orange-100 sm:flex sm:items-center sm:justify-between sm:gap-8">
          <div>
            <div className="flex items-center gap-2 text-orange-600"><CareSymbol kind="express" className="size-7" /><span className="font-display text-xl font-bold text-ink">Express laundry</span></div>
            <p className="mt-2 max-w-2xl text-ink-soft">Choose Express when you book and we will do your order first. It costs a little extra.</p>
          </div>
          <Link to="/book" className="btn btn-primary mt-5 shrink-0 sm:mt-0">Book a service</Link>
        </div>
      </Container>
    </>
  );
}

export function ServiceDetailPage() {
  const { slug } = useParams();
  const { services, ready } = useBusiness();
  const service = services.find((s) => s.slug === slug);
  usePageTitle(service?.name ?? 'Service');
  if (!service) return ready ? <NotFound /> : null;
  const unit = PRICING_UNIT_LABEL[service.pricingMethod];
  const others = services.filter((s) => s.id !== service.id).slice(0, 3);
  return (
    <>
      <section className="relative overflow-hidden bg-suds">
        <Container className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <Link to="/services" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline"><ArrowLeft className="size-4" />All services</Link>
            <div className="mt-6 flex gap-2 text-teal-700">{service.symbols.map((s) => <span key={s} className="grid size-12 place-items-center rounded-2xl bg-white shadow-soft"><CareSymbol kind={s} className="size-7" /></span>)}</div>
            <h1 className="mt-5 text-[clamp(2.4rem,6vw,4.4rem)] font-extrabold leading-[1]">{service.name}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">{service.description}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <TurnaroundChip hours={service.turnaroundHours} />
              {service.expressAvailable && <span className="rounded-full bg-orange-100 px-3 py-1 text-sm font-semibold text-orange-700">Express available</span>}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={`/book?service=${service.id}`} className="btn btn-primary px-7 py-4 text-base">Book {service.name.toLowerCase()} <ArrowRight className="size-5" /></Link>
              <Link to="/pricing" className="btn btn-ghost px-6 py-4 text-base">See pricing</Link>
            </div>
          </div>
          <Porthole className="mx-auto w-full max-w-[340px]" />
        </Container>
      </section>
      <Container className="grid gap-8 py-16 sm:py-20 lg:grid-cols-3">
        <div className="care-tag px-7 pb-7 pt-11">
          <span className="care-tag-hole" />
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink-mute">How we charge</h2>
          <div className="mt-3 font-display text-3xl font-extrabold text-teal-800">{service.unitPriceKobo === null ? 'On request' : formatNaira(service.unitPriceKobo)}</div>
          <div className="mt-1 text-ink-soft">{unit.per}{service.minQuantity ? ` · minimum ${service.minQuantity} ${unit.unit}${service.minQuantity > 1 ? 's' : ''}` : ''}</div>
          <p className="mt-4 text-sm leading-relaxed text-ink-mute">
            {service.pricingMethod === 'per_kg'
              ? 'Tell us the rough weight when you book. We weigh it properly when it gets to us. If the price changes, we ask you first.'
              : 'Tell us how many pieces when you book. We count them when they get to us. If the price changes, we ask you first.'}
          </p>
        </div>
        <div className="rounded-[28px] bg-white p-7 ring-1 ring-line lg:col-span-2">
          <h2 className="text-2xl font-bold">Good for</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {service.examples.map((e) => (
              <li key={e} className="flex items-center gap-3 rounded-2xl bg-suds px-4 py-3 font-semibold"><span className="grid size-7 place-items-center rounded-full bg-teal-700 text-white"><Check className="size-4" /></span>{e}</li>
            ))}
          </ul>
          <p className="mt-6 text-ink-soft">Not sure this is the right service? Add a note when you book. We check everything when it gets to us, and we will tell you if something needs a different service.</p>
        </div>
      </Container>
      <section className="bg-suds py-16">
        <Container>
          <h2 className="text-2xl font-bold">Other services</h2>
          <div className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">{others.map((s) => <ServiceTag key={s.id} service={s} />)}</div>
        </Container>
      </section>
    </>
  );
}
