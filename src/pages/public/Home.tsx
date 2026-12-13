import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { EASE, MaskLine, Reveal, Stagger, StaggerItem } from '@/components/motion/Reveal';
import { ArrowRight, Bike, Clock, MapPin, MessageCircle, Phone, Store, Truck } from 'lucide-react';
import { Porthole } from '@/components/brand/Porthole';
import { Bubbles } from '@/components/brand/Bubbles';
import { ProgramDial } from '@/components/brand/ProgramDial';
import { Clothesline } from '@/components/brand/Clothesline';
import { CareSymbol } from '@/components/brand/CareSymbol';
import { Waterline } from '@/components/brand/Waterline';
import { Accordion, Container, SectionHeading, ServiceTag } from '@/components/ui';
import { FAQS, HOW_IT_WORKS, WHY_US } from '@/content/site';
import { useBusiness, whatsappLink } from '@/app/providers/BusinessProvider';
import { hoursConfigured, to12h } from '@/lib/hours';
import { WEEKDAYS } from '@shared/settings';
import { cn } from '@/lib/cn';

const FULFIL = [
  { id: 'pickup_delivery', label: 'Pickup & delivery', icon: Truck },
  { id: 'dropoff', label: 'Drop off', icon: Store },
  { id: 'pickup_only', label: 'Pickup only', icon: Bike },
] as const;

function Hero() {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  // The machine drifts a touch slower than the page. Barely noticeable, but it adds depth.
  const drift = useTransform(scrollY, [0, 700], [0, reduce ? 0 : 48]);
  const fadeUp = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1, ease: EASE, delay },
  });
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white via-white to-suds">
      <Bubbles count={7} seed={2} />
      <Container className="relative grid items-center gap-12 pb-16 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-16">
        <div>
          <motion.span {...fadeUp(0)} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-teal-800 shadow-soft ring-1 ring-line">
            <MapPin className="size-4 text-orange-500" /> Oja Ife, Ile-Ife · Osun State
          </motion.span>
          <h1 className="mt-6 text-[clamp(2.8rem,7.4vw,5.6rem)] font-extrabold leading-[0.95] tracking-[-0.035em]">
            <MaskLine delay={0.1}>Clean clothes,</MaskLine>
            <MaskLine delay={0.2} className="pb-3">
              <span className="relative inline-block text-teal-600">
                without the
                <svg aria-hidden viewBox="0 0 300 20" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full text-orange-400">
                  <path d="M2 14 C 50 2 100 2 150 10 S 250 18 298 6" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray="320" strokeDashoffset={reduce ? 0 : 320} style={{ animation: reduce ? undefined : 'draw 1.3s var(--ease-out-soft) 1s forwards' }} />
                </svg>
              </span>
            </MaskLine>
            <MaskLine delay={0.3}>stress.</MaskLine>
          </h1>
          <motion.p {...fadeUp(0.45)} className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft sm:text-xl">
            We wash, iron and dry clean your clothes. We can pick them up from your house, or you can bring them to our shop. Follow your order on your phone until you get it back.
          </motion.p>
          <motion.div {...fadeUp(0.55)} className="mt-8 flex flex-wrap gap-3">
            <Link to="/book" className="btn btn-primary px-7 py-4 text-base">Book a laundry service <ArrowRight className="size-5" /></Link>
            <Link to="/how-it-works" className="btn btn-ghost px-6 py-4 text-base">See how it works</Link>
          </motion.div>
          <motion.dl {...fadeUp(0.7)} className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[
              ['By weight', 'Everyday wash'],
              ['Per piece', 'Dry clean & iron'],
              ['Follow it', 'On your phone'],
            ].map(([a, b]) => (
              <div key={a} className="rounded-2xl bg-white/80 px-3 py-3 ring-1 ring-line backdrop-blur">
                <dt className="font-display text-lg font-bold text-teal-800">{a}</dt>
                <dd className="text-[13px] text-ink-mute">{b}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        <motion.div
          style={{ y: drift }}
          initial={reduce ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, ease: EASE, delay: 0.15 }}
          className="relative mx-auto w-full max-w-[520px]"
        >
          {/* the machine body behind the door */}
          <div aria-hidden className="absolute inset-[-6%_-4%_-10%_-4%] rounded-[56px] bg-gradient-to-b from-white to-[#eef4f3] shadow-soft ring-1 ring-line" />
          <div aria-hidden className="absolute left-[4%] right-[4%] top-[-2%] flex items-center justify-between">
            <div className="lcd flex items-center gap-3 rounded-xl px-4 py-2">
              <span className="lcd-text text-sm font-bold">COTTON 40°</span>
              <span className="lcd-dim text-xs">SPIN 1200</span>
              <span className="lcd-text lcd-cursor text-sm">▮</span>
            </div>
            <div className="flex gap-2">
              <span className="size-3 rounded-full bg-orange-400 animate-led" />
              <span className="size-3 rounded-full bg-teal-200" />
              <span className="size-3 rounded-full bg-teal-200" />
            </div>
          </div>
          <Porthole className="relative mx-auto mt-[14%] w-[86%]" />
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 16, rotate: -1 }}
            animate={{ opacity: 1, y: 0, rotate: -3 }}
            transition={{ duration: 1.1, ease: EASE, delay: 1.05 }}
            className="absolute -bottom-4 -left-2 rounded-2xl bg-white px-4 py-3 shadow-tag ring-1 ring-line sm:-left-8"
          >
            <div className="flex items-center gap-2 text-teal-700"><CareSymbol kind="wash" className="size-6" /><CareSymbol kind="iron" className="size-6" /><CareSymbol kind="dryclean" className="size-6" /></div>
            <div className="mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-ink-mute">Washed the right way</div>
          </motion.div>
        </motion.div>
      </Container>
    </section>
  );
}

function QuickBook() {
  const { services } = useBusiness();
  const nav = useNavigate();
  const [service, setService] = useState(services[0]?.id ?? '');
  const [method, setMethod] = useState<(typeof FULFIL)[number]['id']>('pickup_delivery');
  return (
    <section className="bg-suds pb-6">
      <Container>
        <Reveal delay={0.1}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            nav(`/book?service=${service}&method=${method}`);
          }}
          className="relative -mt-2 grid gap-4 rounded-[32px] bg-teal-950 p-5 text-white shadow-soft sm:p-6 lg:grid-cols-[auto_1.2fr_1.6fr_auto] lg:items-end"
        >
          <div className="flex items-center gap-3 lg:pb-2">
            <span className="grid size-12 place-items-center rounded-full bg-orange-400 text-teal-950"><CareSymbol kind="wash" className="size-7" /></span>
            <div>
              <div className="font-display text-xl font-bold">Start a booking</div>
              <div className="text-sm text-teal-200">See the price before you book</div>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-teal-200">Service</span>
            <select value={service} onChange={(e) => setService(e.target.value)} className="w-full rounded-2xl border-0 bg-white/10 px-4 py-3.5 text-[15px] font-semibold text-white ring-1 ring-white/15 focus:outline-none focus:ring-2 focus:ring-orange-400 [&>option]:text-ink">
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <fieldset>
            <legend className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-teal-200">Pickup or drop off?</legend>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-white/15">
              {FULFIL.map((f) => (
                <label key={f.id} className={cn('flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-center text-[13px] font-semibold transition sm:text-sm', method === f.id ? 'bg-white text-teal-900' : 'text-teal-100 hover:bg-white/5')}>
                  <input type="radio" name="method" value={f.id} checked={method === f.id} onChange={() => setMethod(f.id)} className="sr-only" />
                  <f.icon className="hidden size-4 sm:block" />
                  {f.label}
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="btn btn-accent px-7 py-3.5 text-base">Continue <ArrowRight className="size-5" /></button>
        </form>
        </Reveal>
      </Container>
    </section>
  );
}

function Services() {
  const { services } = useBusiness();
  return (
    <section className="bg-suds py-20 sm:py-24">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading eyebrow="Services" title={<>What we <span className="text-teal-600">can do for you</span></>} intro="Everyday clothes are priced by weight. Special clothes are priced per piece." />
          <Link to="/services" className="btn btn-ghost">All services <ArrowRight className="size-4" /></Link>
        </div>
        <Stagger className="mt-12 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => <StaggerItem key={s.id}><ServiceTag service={s} index={i} /></StaggerItem>)}
        </Stagger>
        <Reveal className="mt-8 flex flex-wrap items-center gap-4 rounded-3xl bg-white px-6 py-5 ring-1 ring-line">
          <span className="grid size-11 place-items-center rounded-full bg-orange-100 text-orange-600"><CareSymbol kind="express" className="size-6" /></span>
          <div className="flex-1">
            <div className="font-display text-lg font-bold">Need it fast? Choose Express.</div>
            <div className="text-[15px] text-ink-soft">We do your order first. It costs a little extra.</div>
          </div>
          <Link to="/book" className="btn btn-primary">Book express</Link>
        </Reveal>
      </Container>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <SectionHeading eyebrow="How it works" title="Six simple steps." intro="Turn the dial to see each step, from booking to getting your clothes back." className="mb-14" />
        <Reveal><ProgramDial steps={HOW_IT_WORKS} /></Reveal>
      </Container>
    </section>
  );
}

function WhyUs() {
  return (
    <section className="relative bg-linen py-20 sm:py-24">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading eyebrow="Why Pristine" title="Why people choose us." intro="We weigh, count and record every order. You can see where your clothes are at any time." />
            <Link to="/about" className="btn btn-ghost mt-8">About Pristine Laundry</Link>
          </div>
          <Stagger className="grid gap-5 sm:grid-cols-2">
            {WHY_US.map((w, i) => (
              <StaggerItem key={w.title} className={cn(i % 2 === 1 && 'sm:translate-y-8')}>
                <div className="h-full rounded-[28px] bg-white p-7 ring-1 ring-orange-100">
                  <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-teal-700"><CareSymbol kind={w.symbol} className="size-7" /></span>
                  <h3 className="mt-5 text-xl font-bold">{w.title}</h3>
                  <p className="mt-2 leading-relaxed text-ink-soft">{w.body}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </Container>
    </section>
  );
}

function PickupDelivery() {
  const reduce = useReducedMotion();
  return (
    <section className="py-20 sm:py-28">
      <Container className="grid items-center gap-14 lg:grid-cols-2">
        <Reveal className="relative order-2 lg:order-1">
          <div className="relative overflow-hidden rounded-[36px] bg-teal-950 p-8 text-white sm:p-10">
            <Bubbles count={4} seed={11} className="opacity-30" />
            <svg aria-hidden viewBox="0 0 400 260" className="relative w-full">
              <path d="M40 210 C 120 210 110 60 200 70 S 300 200 360 60" fill="none" stroke="#45a8a0" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
              {!reduce && (
                // A rider making the trip from the shop to your door, unhurried.
                <circle r="6" fill="#f6b878" style={{ filter: 'drop-shadow(0 0 6px rgb(233 149 72 / .8))' }}>
                  <animateMotion dur="7s" repeatCount="indefinite" path="M40 210 C 120 210 110 60 200 70 S 300 200 360 60" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="spline" keySplines="0.45 0 0.3 1;0 0 1 1" />
                </circle>
              )}
              <circle cx="40" cy="210" r="22" fill="#e99548" />
              <circle cx="360" cy="60" r="22" fill="#fff" />
            </svg>
            <div className="absolute left-[9%] top-[72%] grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center text-teal-950 sm:left-[10.5%] sm:top-[76%]"><Store className="size-5" /></div>
            <div className="absolute right-[9%] top-[24%] grid size-11 translate-x-1/2 -translate-y-1/2 place-items-center text-teal-900 sm:right-[10.5%] sm:top-[26%]"><MapPin className="size-5" /></div>
            <div className="relative mt-4 flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-teal-200">
              <span>Pristine · Oja Ife</span>
              <span>Your door</span>
            </div>
          </div>
          <div className="absolute -right-3 -top-5 rotate-3 rounded-2xl bg-white px-4 py-3 shadow-tag ring-1 ring-line">
            <div className="flex items-center gap-2 font-semibold"><Clock className="size-4 text-orange-500" /> You choose the time</div>
          </div>
        </Reveal>
        <div className="order-1 lg:order-2">
          <SectionHeading eyebrow="Pickup & delivery" title="We come to you. Or you come to us." intro="There are three ways to give us your clothes. Choose the one that works for you." />
          <Stagger as="ul" className="mt-8 grid gap-3">
            {[
              { icon: Truck, t: 'Pickup & delivery', d: 'Our rider picks up from your house at the time you chose, and brings it back when it is ready.' },
              { icon: Store, t: 'Drop off at our shop', d: 'Bring your clothes to our shop in Oja Ife. Pick them up when they are ready, or ask us to deliver.' },
              { icon: Bike, t: 'Pickup only', d: 'We pick up from your house. You collect from the shop when it is ready.' },
            ].map((x) => (
              <StaggerItem as="li" key={x.t} className="flex gap-4 rounded-3xl bg-suds p-5 ring-1 ring-teal-100">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-teal-700 shadow-soft"><x.icon className="size-6" /></span>
                <div>
                  <div className="font-display text-lg font-bold">{x.t}</div>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{x.d}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
          <p className="mt-5 text-sm text-ink-mute">We pick up around Oja Ife. If you live outside this area, book anyway and we will let you know.</p>
        </div>
      </Container>
    </section>
  );
}

function Testimonials() {
  // Real reviews come from customers after finished orders. Until the first ones arrive,
  // the line holds these cards instead of made-up quotes.
  const cards = [
    { t: 'Your review can be here', d: 'After each order, you can rate us and tell others how it went.' },
    { t: 'Only real customers', d: 'Only people who have used our service can leave a review.' },
    { t: 'We read every review', d: 'Not happy with something? Tell us from your account and we will fix it.' },
  ];
  return (
    <section className="relative overflow-hidden bg-suds py-20 sm:py-24">
      <Container>
        <SectionHeading align="center" eyebrow="Reviews" title="What our customers say." intro="Reviews from our customers will show here." />
        <Clothesline
          className="mt-12"
          items={cards.map((c, i) => (
            <figure key={c.t} className="rounded-[22px] bg-white p-6 pt-8 shadow-tag ring-1 ring-line">
              <div className="flex gap-1 text-orange-400" aria-hidden>{'★★★★★'.split('').map((s, j) => <span key={j} className={i === 0 ? 'opacity-30' : ''}>{s}</span>)}</div>
              <blockquote className="mt-3 font-display text-xl font-bold">{c.t}</blockquote>
              <figcaption className="mt-2 text-[15px] leading-relaxed text-ink-soft">{c.d}</figcaption>
            </figure>
          ))}
        />
        <Reveal className="mt-12 text-center">
          <Link to="/book" className="btn btn-primary">Book your first wash</Link>
        </Reveal>
      </Container>
    </section>
  );
}

function Faq() {
  return (
    <section className="py-20 sm:py-24">
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHeading eyebrow="FAQ" title="Common questions." />
          <Link to="/faq" className="btn btn-ghost mt-8">Read all FAQs</Link>
        </div>
        <Reveal><Accordion items={FAQS.slice(0, 5)} /></Reveal>
      </Container>
    </section>
  );
}

function Contact() {
  const { settings } = useBusiness();
  const branch = settings.branches[0];
  const wa = whatsappLink(settings.whatsapp, 'Hello Pristine Laundry, I would like to book a laundry service.');
  const hoursSet = hoursConfigured(settings.openingHours);
  return (
    <section className="pb-20 sm:pb-28">
      <Container>
        <Reveal y={24} className="relative overflow-hidden rounded-[40px] bg-teal-700 text-white">
          <Bubbles count={6} seed={5} className="opacity-50" />
          <div className="relative grid gap-10 p-8 sm:p-12 lg:grid-cols-[1.1fr_0.9fr] lg:p-16">
            <div>
              <span className="eyebrow text-orange-200"><span className="size-1.5 rounded-full bg-orange-400" />Visit us</span>
              <h2 className="mt-3 text-[clamp(2rem,4.5vw,3.4rem)] font-extrabold leading-[1.02] text-white">Visit our shop or book online.</h2>
              <p className="mt-4 max-w-lg text-lg text-teal-50">Come to our shop in Oja Ife, or book online and we will come to you.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/book" className="btn btn-accent px-7 py-4 text-base">Book a laundry service</Link>
                {wa && <a href={wa} className="btn bg-white/10 px-6 py-4 text-base text-white ring-1 ring-white/25 hover:bg-white/20"><MessageCircle className="size-5" />WhatsApp us</a>}
              </div>
            </div>
            <div className="grid gap-3 self-center">
              <div className="flex gap-4 rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
                <MapPin className="size-6 shrink-0 text-orange-300" />
                <div><div className="font-semibold">Shop</div><div className="text-teal-50">{branch.address}, {branch.city}, {branch.state}</div></div>
              </div>
              <div className="flex gap-4 rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
                <Clock className="size-6 shrink-0 text-orange-300" />
                <div>
                  <div className="font-semibold">Opening hours</div>
                  {hoursSet ? (
                    <ul className="mt-1 grid gap-0.5 text-sm text-teal-50">
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                        const h = settings.openingHours[d];
                        return <li key={d} className="flex justify-between gap-6"><span>{WEEKDAYS[d]}</span><span>{h ? `${to12h(h.open)} to ${to12h(h.close)}` : 'Closed'}</span></li>;
                      })}
                    </ul>
                  ) : (
                    <div className="text-teal-50">Coming soon.</div>
                  )}
                </div>
              </div>
              <div className="flex gap-4 rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
                <Phone className="size-6 shrink-0 text-orange-300" />
                <div><div className="font-semibold">Phone</div><div className="text-teal-50">{settings.phone ? <a href={`tel:${settings.phone}`} className="underline-offset-4 hover:underline">{settings.phone}</a> : 'Coming soon'}</div></div>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <QuickBook />
      <Services />
      <Waterline from="var(--color-suds)" to="#ffffff" />
      <HowItWorks />
      <WhyUs />
      <PickupDelivery />
      <Waterline from="#ffffff" to="var(--color-suds)" />
      <Testimonials />
      <Faq />
      <Contact />
    </>
  );
}
