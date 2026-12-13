import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Porthole } from '@/components/brand/Porthole';
import { ProgramDial } from '@/components/brand/ProgramDial';
import { CareSymbol } from '@/components/brand/CareSymbol';
import { Accordion, Container, PageHero, SectionHeading } from '@/components/ui';
import { FAQS, HOW_IT_WORKS, WHY_US } from '@/content/site';
import { useBusiness, whatsappLink } from '@/app/providers/BusinessProvider';
import { hoursConfigured, to12h } from '@/lib/hours';
import { usePageTitle } from '@/lib/usePageTitle';
import { WEEKDAYS } from '@shared/settings';
import { cn } from '@/lib/cn';

export function AboutPage() {
  usePageTitle('About us');
  return (
    <>
      <PageHero eyebrow="About Pristine" title={<>A laundry in Oja Ife you <span className="text-teal-600">can trust.</span></>} intro="We take care of your clothes like they are our own. And you can always see where they are." />
      <Container className="grid items-center gap-14 py-16 sm:py-24 lg:grid-cols-2">
        <div className="relative mx-auto w-full max-w-[420px]">
          <div aria-hidden className="absolute inset-[-8%] rounded-full bg-suds" />
          <img src="/brand/pristine-logo.png" alt="Pristine Laundry logo" className="relative mx-auto w-full max-w-[300px] rounded-full shadow-soft" width={225} height={225} />
        </div>
        <div>
          <SectionHeading eyebrow="Our story" title="Wash. Care. Freshness. Convenience." />
          <div className="mt-6 grid gap-4 text-lg leading-relaxed text-ink-soft">
            <p>We are a local laundry in Oja Ife, Ile-Ife. We wash, iron and dry clean everyday clothes, native wear, soft fabrics, bedding and home items.</p>
            <p>What makes us different is that we keep record of everything. We weigh and count every order when it gets to us, and you can follow it on your phone. If the price changes, we ask you first.</p>
            <p>We are starting with one shop and pickup around Oja Ife. With time, we will add more riders, more areas and more branches.</p>
          </div>
        </div>
      </Container>
      <section className="bg-linen py-16 sm:py-20">
        <Container>
          <SectionHeading eyebrow="What we promise" title="Our promise to you." />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_US.map((w) => (
              <div key={w.title} className="rounded-[28px] bg-white p-6 ring-1 ring-orange-100">
                <CareSymbol kind={w.symbol} className="size-8 text-teal-700" />
                <h3 className="mt-4 text-lg font-bold">{w.title}</h3>
                <p className="mt-2 text-[15px] text-ink-soft">{w.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}

export function HowItWorksPage() {
  usePageTitle('How it works');
  return (
    <>
      <PageHero eyebrow="How it works" title="How it works." intro="Book online, give us your clothes, agree to the price, and follow your order until you get it back. Turn the dial to see each step." />
      <Container className="py-16 sm:py-24"><ProgramDial steps={HOW_IT_WORKS} auto={false} /></Container>
      <section className="bg-suds py-16 sm:py-20">
        <Container className="grid gap-8 lg:grid-cols-2">
          {[
            { t: 'Bring it to the shop', steps: ['Book online or just walk in', 'Get your order number', 'We check, weigh and record your clothes', 'Agree to the price and pay', 'Pick up, or ask us to deliver'] },
            { t: 'We pick up from your house', steps: ['Book and choose a time', 'We confirm your booking', 'Our rider picks up from you', 'Agree to the price and pay', 'We deliver and you confirm'] },
          ].map((j) => (
            <div key={j.t} className="rounded-[32px] bg-white p-8 ring-1 ring-line">
              <h2 className="text-2xl font-bold">{j.t}</h2>
              <ol className="mt-6 grid gap-0">
                {j.steps.map((s, i) => (
                  <li key={s} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < j.steps.length - 1 && <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-0.5 bg-teal-100" />}
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-teal-700 font-mono text-xs font-bold text-white">{i + 1}</span>
                    <span className="pt-1 font-semibold">{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </Container>
        <Container className="mt-10 text-center"><Link to="/book" className="btn btn-primary px-7 py-4 text-base">Book a laundry service <ArrowRight className="size-5" /></Link></Container>
      </section>
    </>
  );
}

export function FaqPage() {
  usePageTitle('FAQ');
  const groups = ['Booking', 'Pricing', 'Payment', 'Care'] as const;
  const [g, setG] = useState<(typeof groups)[number] | 'All'>('All');
  const items = g === 'All' ? FAQS : FAQS.filter((f) => f.group === g);
  return (
    <>
      <PageHero eyebrow="FAQ" title="Common questions." intro="Answers about booking, prices, payment and how we care for your clothes." />
      <Container className="max-w-4xl py-14 sm:py-20">
        <div className="mb-8 flex flex-wrap gap-2" role="tablist">
          {(['All', ...groups] as const).map((x) => (
            <button key={x} role="tab" aria-selected={g === x} onClick={() => setG(x)} className={cn('rounded-full px-4 py-2 text-sm font-semibold ring-1 transition', g === x ? 'bg-teal-700 text-white ring-teal-700' : 'bg-white text-ink-soft ring-line hover:ring-teal-300')}>{x}</button>
          ))}
        </div>
        <Accordion key={g} items={items} />
        <p className="mt-10 text-center text-ink-soft">Still have a question? <Link to="/contact" className="font-semibold text-teal-700 underline underline-offset-4">Contact us</Link>.</p>
      </Container>
    </>
  );
}

export function ContactPage() {
  usePageTitle('Contact');
  const { settings } = useBusiness();
  const b = settings.branches[0];
  const wa = whatsappLink(settings.whatsapp, 'Hello Pristine Laundry!');
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.address}, ${b.city}, ${b.state}, Nigeria`)}`;
  const cards = [
    { icon: Phone, t: 'Call us', v: settings.phone, href: settings.phone ? `tel:${settings.phone}` : null },
    { icon: MessageCircle, t: 'WhatsApp', v: settings.whatsapp, href: wa },
    { icon: Mail, t: 'Email', v: settings.email, href: settings.email ? `mailto:${settings.email}` : null },
  ];
  return (
    <>
      <PageHero eyebrow="Contact" title="Contact us." intro="Visit our shop in Oja Ife, or reach us by phone or WhatsApp. The fastest way to start is to book online." />
      <Container className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_1fr]">
        <div className="grid content-start gap-4">
          {cards.map((c) => (
            <div key={c.t} className="flex items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-line">
              <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-teal-700"><c.icon className="size-6" /></span>
              <div className="flex-1">
                <div className="font-display text-lg font-bold">{c.t}</div>
                {c.v && c.href ? <a href={c.href} className="text-teal-700 underline-offset-4 hover:underline">{c.v}</a> : <span className="text-ink-mute">Coming soon</span>}
              </div>
            </div>
          ))}
          <div className="flex gap-4 rounded-3xl bg-white p-5 ring-1 ring-line">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Clock className="size-6" /></span>
            <div className="flex-1">
              <div className="font-display text-lg font-bold">Opening hours</div>
              {hoursConfigured(settings.openingHours) ? (
                <ul className="mt-2 grid gap-1 text-[15px]">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const h = settings.openingHours[d];
                    return <li key={d} className="flex justify-between"><span className="text-ink-soft">{WEEKDAYS[d]}</span><span className="font-semibold">{h ? `${to12h(h.open)} to ${to12h(h.close)}` : 'Closed'}</span></li>;
                  })}
                </ul>
              ) : <span className="text-ink-mute">Coming soon</span>}
            </div>
          </div>
          <Link to="/book" className="btn btn-primary mt-2 justify-self-start px-7 py-4 text-base">Book a laundry service</Link>
        </div>
        <div className="relative overflow-hidden rounded-[36px] bg-teal-950 p-8 text-white">
          <div className="relative z-10">
            <span className="eyebrow text-orange-200"><span className="size-1.5 rounded-full bg-orange-400" />The shop</span>
            <h2 className="mt-3 text-3xl font-bold text-white">{settings.businessName}</h2>
            <p className="mt-3 flex items-start gap-2 text-lg text-teal-100"><MapPin className="mt-1 size-5 shrink-0 text-orange-300" />{b.address}, {b.city}, {b.state}</p>
            <a href={maps} target="_blank" rel="noreferrer" className="btn btn-accent mt-6">Open in Google Maps <ExternalLink className="size-4" /></a>
          </div>
          <Porthole className="absolute -bottom-16 -right-16 w-[320px] opacity-90" />
        </div>
      </Container>
    </>
  );
}

function Legal({ title, updated, sections }: { title: string; updated: string; sections: { h: string; p: string[] }[] }) {
  usePageTitle(title);
  return (
    <>
      <PageHero eyebrow="Legal" title={title} intro={`Draft. Last updated ${updated}. The owner will check and finish this before the site goes live.`} />
      <Container className="max-w-3xl py-14 sm:py-20">
        <div className="grid gap-10">
          {sections.map((s) => (
            <section key={s.h}>
              <h2 className="text-2xl font-bold">{s.h}</h2>
              {s.p.map((p) => <p key={p} className="mt-3 leading-relaxed text-ink-soft">{p}</p>)}
            </section>
          ))}
        </div>
      </Container>
    </>
  );
}

export function PrivacyPage() {
  return (
    <Legal
      title="Privacy policy"
      updated="28 November 2026"
      sections={[
        { h: 'Who we are', p: ['Pristine Laundry is in Oja Ife, Ile-Ife, Osun State, Nigeria. We look after the personal information you give us on this website.'] },
        { h: 'What we collect', p: ['Your name, phone number, email and password. We do not store your password as plain text, so nobody can read it. We also keep your pickup and delivery address, your order details, any photos you upload, and your payment reference. We never see your full card details. Paystack handles online payments.', 'When a rider is picking up or delivering your order, we use their location to show you where they are. We do not track riders when they are not on a job.'] },
        { h: 'Why we use it', p: ['To take your bookings, pick up and deliver your clothes, confirm payments, send you updates about your orders, handle complaints, and keep our business records. If you agree, we may send you updates and offers on WhatsApp. You can stop these at any time.'] },
        { h: 'Who we share it with', p: ['We only share your information with the services that help us run Pristine, like payments, email, WhatsApp, maps and website hosting. We never sell your information.'] },
        { h: 'Your rights', p: ['Under the Nigeria Data Protection Act 2023, you can ask us to show you, change or delete your information. You can also tell us to stop using it. Just contact us.'] },
        { h: 'Keeping it safe', p: ['Our website uses a secure connection. Staff can only see what they need for their job. We keep a record of important changes and back up our data often.'] },
      ]}
    />
  );
}

export function TermsPage() {
  return (
    <Legal
      title="Terms and conditions"
      updated="28 November 2026"
      sections={[
        { h: 'Bookings', p: ['When you book, you are asking for our service. Most bookings are confirmed straight away. Some are checked by our team first. We may confirm it, suggest another time, or say no and tell you why.'] },
        { h: 'Prices', p: ['The price you see when you book is based on what you tell us. We weigh and count your clothes when they get to us. If the price changes, we ask you first. You pay nothing extra until you agree.'] },
        { h: 'Payment', p: ['You can pay online with Paystack, by bank transfer, or with cash. We only mark your order as paid after we confirm the money has come in. A screenshot alone is not proof of payment.'] },
        { h: 'Cancelling', p: ['You can cancel from your account before your clothes get to us. After that, please contact us. Once we start washing, we may not be able to cancel.'] },
        { h: 'Caring for your clothes', p: ['When you book, tell us about soft fabrics, stains or anything special. We write down the condition of what we receive. Please check your pockets. We are not responsible for things left in pockets, or for damage from a bad fabric or a wrong care label.'] },
        { h: 'Complaints and refunds', p: ['If there is a problem, tell us from your account. We will check the record of your order. If we agree to a refund, we will pay it back the same way you paid, where possible.'] },
      ]}
    />
  );
}
