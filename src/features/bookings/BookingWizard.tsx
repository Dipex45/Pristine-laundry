import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Bike, Check, CheckCircle2, Clock3, Minus, Plus, Sparkles, Store, Truck, XCircle } from 'lucide-react';
import { PRICING_UNIT_LABEL, type Service } from '@shared/catalog';
import { formatNaira } from '@shared/money';
import { estimate, PricingError, type Estimate, type Fulfilment } from '@shared/pricing';
import type { TimeSlot } from '@shared/approval';
import { CareSymbol } from '@/components/brand/CareSymbol';
import { Porthole } from '@/components/brand/Porthole';
import { Notice, Spinner } from '@/components/ui';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import { api, ApiError } from '@/services/api';
import type { SavedAddress } from '@/pages/customer/Extras';
import { cn } from '@/lib/cn';
import { to12h } from '@/lib/hours';

const DRAFT_KEY = 'pl_booking_draft';

interface Draft {
  lines: Record<string, number>;
  express: boolean;
  specialGarments: boolean;
  fulfilment: Fulfilment;
  areaId: string;
  addressLine: string;
  landmark: string;
  date: string;
  slotId: string;
  instructions: string;
}

interface CreatedOrder {
  order: { id: string; number: string; status: string; approval: { decision: 'auto_accepted' | 'review' | 'rejected'; reasons: string[] } };
  alternativeSlots: TimeSlot[];
}

const FULFIL: { id: Fulfilment; label: string; body: string; icon: typeof Truck }[] = [
  { id: 'pickup_delivery', label: 'Pickup & delivery', body: 'We collect from your door and bring it back.', icon: Truck },
  { id: 'dropoff', label: 'Drop off at shop', body: 'You bring it to our shop in Oja Ife.', icon: Store },
  { id: 'pickup_only', label: 'Pickup only', body: 'We pick up. You collect from the shop.', icon: Bike },
];

function lagosDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(d);
}

function step(service: Service) {
  return service.pricingMethod === 'per_kg' ? 0.5 : 1;
}

function defaultQty(service: Service) {
  return service.pricingMethod === 'per_kg' ? 3 : 1;
}

/** The machine display: a live estimate that updates as the customer chooses. */
function EstimateDisplay({ est, error, services }: { est: Estimate | null; error: string | null; services: Service[] }) {
  return (
    <div className="rounded-[30px] bg-gradient-to-b from-white to-suds p-4 shadow-soft ring-1 ring-line">
      <div className="mb-3 flex items-center justify-between px-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-ink-mute">Estimate</span>
        <span className="flex gap-1.5"><span className="size-2.5 rounded-full bg-orange-400 animate-led" /><span className="size-2.5 rounded-full bg-teal-200" /></span>
      </div>
      <div className="lcd rounded-2xl p-5">
        {!est || error ? (
          <div className="lcd-dim min-h-[92px] text-sm leading-relaxed">{error ?? 'CHOOSE A SERVICE TO START'}<span className="lcd-cursor"> ▮</span></div>
        ) : (
          <>
            <div className="grid gap-1.5 text-[13px]">
              {est.lines.map((l) => {
                const s = services.find((x) => x.id === l.serviceId)!;
                return (
                  <div key={l.serviceId} className="flex justify-between gap-3">
                    <span className="lcd-dim truncate uppercase">{l.name} ×{l.quantity}{s.pricingMethod === 'per_kg' ? 'KG' : ''}</span>
                    <span className="lcd-text">{l.totalKobo === null ? 'TBC' : formatNaira(l.totalKobo)}</span>
                  </div>
                );
              })}
              {est.logisticsFeesKobo > 0 && <div className="flex justify-between"><span className="lcd-dim">PICKUP/DELIVERY</span><span className="lcd-text">{formatNaira(est.logisticsFeesKobo)}</span></div>}
              {est.expressFeeKobo > 0 && <div className="flex justify-between"><span className="lcd-dim">EXPRESS</span><span className="lcd-text">{formatNaira(est.expressFeeKobo)}</span></div>}
              {est.discountKobo > 0 && <div className="flex justify-between"><span className="lcd-dim">DISCOUNT</span><span className="lcd-text">-{formatNaira(est.discountKobo)}</span></div>}
              {est.taxKobo > 0 && <div className="flex justify-between"><span className="lcd-dim">TAX</span><span className="lcd-text">{formatNaira(est.taxKobo)}</span></div>}
            </div>
            <div className="mt-4 flex items-end justify-between border-t border-teal-800 pt-3">
              <span className="lcd-dim text-xs">{est.complete ? 'TOTAL' : 'SO FAR'}</span>
              <span className="lcd-text text-3xl font-bold">{est.complete || est.totalKobo > 0 ? formatNaira(est.totalKobo) : '₦ ---'}</span>
            </div>
          </>
        )}
      </div>
      {est && !error && est.pending.length > 0 && (
        <div className="mt-3 rounded-2xl bg-white px-4 py-3 text-[13px] text-ink-soft ring-1 ring-line">
          <div className="font-semibold text-ink">We will confirm after we weigh:</div>
          <ul className="mt-1 list-disc pl-4">{est.pending.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      <p className="mt-3 px-2 text-[12px] leading-relaxed text-ink-mute">This price may change after we weigh your clothes. If it does, we ask you first.</p>
    </div>
  );
}

function Stepper({ value, onChange, min, stepBy, unit }: { value: number; onChange: (v: number) => void; min: number; stepBy: number; unit: string }) {
  return (
    <div className="inline-flex items-center rounded-full bg-white ring-1 ring-line">
      <button type="button" className="grid size-10 place-items-center rounded-full text-teal-800 hover:bg-teal-50 disabled:opacity-40" onClick={() => onChange(Math.max(min, +(value - stepBy).toFixed(1)))} disabled={value <= min} aria-label="Decrease"><Minus className="size-4" /></button>
      <label className="flex items-baseline gap-1 px-1">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          step={stepBy}
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value)))}
          className="w-12 bg-transparent text-center font-mono text-[15px] font-bold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          aria-label={`Quantity in ${unit}`}
        />
        <span className="text-xs font-semibold text-ink-mute">{unit}</span>
      </label>
      <button type="button" className="grid size-10 place-items-center rounded-full text-teal-800 hover:bg-teal-50" onClick={() => onChange(+(value + stepBy).toFixed(1))} aria-label="Increase"><Plus className="size-4" /></button>
    </div>
  );
}

export function BookingWizard({ inPortal = false }: { inPortal?: boolean }) {
  const { services, settings } = useBusiness();
  const { user } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const topRef = useRef<HTMLDivElement>(null);

  const initial = useMemo<Draft>(() => {
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      if (saved) return JSON.parse(saved) as Draft;
    } catch { /* ignore */ }
    const pre = params.get('service');
    const method = params.get('method') as Fulfilment | null;
    const svc = services.find((s) => s.id === pre);
    return {
      lines: svc ? { [svc.id]: defaultQty(svc) } : {},
      express: false,
      specialGarments: false,
      fulfilment: method && FULFIL.some((f) => f.id === method) ? method : 'pickup_delivery',
      areaId: settings.areas.find((a) => a.active)?.id ?? '',
      addressLine: '',
      landmark: '',
      date: lagosDate(1),
      slotId: settings.slots[0]?.id ?? '',
      instructions: '',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [d, setD] = useState<Draft>(initial);
  const [stepIdx, setStepIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatedOrder | null>(null);
  const idemKey = useRef(crypto.randomUUID());
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [saveAddress, setSaveAddress] = useState(false);

  // Saved addresses: fill in the main one if the address box is still empty.
  useEffect(() => {
    if (!user) return;
    api<SavedAddress[]>('/addresses')
      .then((list) => {
        setSaved(list);
        const main = list.find((a) => a.isDefault) ?? list[0];
        if (main) setD((p) => (p.addressLine ? p : { ...p, addressLine: main.line, landmark: main.landmark ?? '', areaId: main.areaId ?? '' }));
      })
      .catch(() => undefined);
  }, [user]);
  const matchesSaved = saved.some((a) => a.line.trim().toLowerCase() === d.addressLine.trim().toLowerCase());

  useEffect(() => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  }, [d]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const toggle = (s: Service) =>
    setD((p) => {
      const lines = { ...p.lines };
      if (lines[s.id] !== undefined) delete lines[s.id];
      else lines[s.id] = defaultQty(s);
      return { ...p, lines };
    });

  const selected = services.filter((s) => d.lines[s.id] !== undefined);
  const expressBlocked = selected.filter((s) => !s.expressAvailable);

  const { est, estError } = useMemo(() => {
    if (selected.length === 0) return { est: null, estError: null };
    try {
      return {
        est: estimate(
          { lines: selected.map((s) => ({ serviceId: s.id, quantity: d.lines[s.id] })), fulfilment: d.fulfilment, express: d.express && settings.pricing.express.enabled && expressBlocked.length === 0 },
          services,
          settings.pricing,
        ),
        estError: null,
      };
    } catch (e) {
      return { est: null, estError: e instanceof PricingError ? e.message.toUpperCase() : 'CHECK YOUR SELECTION' };
    }
  }, [selected, d.lines, d.fulfilment, d.express, services, settings.pricing, expressBlocked.length]);

  const needsPickup = d.fulfilment !== 'dropoff';
  const steps = ['Services', 'Pickup', 'Check'];
  const canNext = [
    selected.length > 0 && !estError,
    !needsPickup || (d.addressLine.trim().length >= 5 && !!d.date && !!d.slotId),
    true,
  ];

  const goStep = (i: number) => {
    setStepIdx(i);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  async function submit() {
    if (!user) {
      nav(`/login?next=${encodeURIComponent(inPortal ? '/customer/bookings/new' : '/book')}`);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const r = await api<CreatedOrder>('/bookings', {
        body: {
          lines: selected.map((s) => ({ serviceId: s.id, quantity: d.lines[s.id] })),
          fulfilment: d.fulfilment,
          express: d.express && expressBlocked.length === 0,
          areaId: needsPickup ? d.areaId || null : null,
          addressLine: needsPickup ? d.addressLine : null,
          landmark: needsPickup ? d.landmark || null : null,
          date: needsPickup ? d.date : null,
          slotId: needsPickup ? d.slotId : null,
          specialGarments: d.specialGarments,
          instructions: d.instructions || null,
          idempotencyKey: idemKey.current,
        },
      });
      // Let the drum spin for a beat so the result feels like a finished cycle.
      await new Promise((res) => setTimeout(res, 900));
      setResult(r);
      sessionStorage.removeItem(DRAFT_KEY);
      if (needsPickup && saveAddress && !matchesSaved) {
        void api('/addresses', { body: { label: saved.length ? 'Other' : 'Home', line: d.addressLine, landmark: d.landmark || null, areaId: d.areaId || null } }).catch(() => undefined);
      }
    } catch (e) {
      setSubmitError(e instanceof ApiError ? e.message : 'We could not send your booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    const dec = result.order.approval.decision;
    const conf = {
      auto_accepted: { icon: CheckCircle2, tone: 'text-teal-700 bg-teal-50', title: 'Booking confirmed!', body: needsPickup ? 'Your pickup is booked. Our rider will come at the time you chose.' : 'Bring your clothes to our shop in Oja Ife and tell us your order number.' },
      review: { icon: Clock3, tone: 'text-orange-600 bg-orange-50', title: 'We got your booking', body: 'We need to check a few things first. We will get back to you soon.' },
      rejected: { icon: XCircle, tone: 'text-red-700 bg-red-50', title: 'We could not accept this booking', body: 'Here is why. You can change it and try again.' },
    }[dec];
    return (
      <div className="mx-auto max-w-2xl text-center">
        <span className={cn('mx-auto grid size-20 place-items-center rounded-full', conf.tone)}><conf.icon className="size-10" /></span>
        <h2 className="mt-6 text-4xl font-extrabold">{conf.title}</h2>
        <p className="mt-3 text-lg text-ink-soft">{conf.body}</p>
        <div className="lcd mx-auto mt-8 inline-flex flex-col items-center rounded-2xl px-8 py-4">
          <span className="lcd-dim text-xs">ORDER NUMBER</span>
          <span className="lcd-text text-3xl font-bold tracking-wider">{result.order.number}</span>
        </div>
        {result.order.approval.reasons.length > 0 && (
          <ul className="mx-auto mt-6 max-w-lg text-left">
            {result.order.approval.reasons.map((r) => <li key={r} className="flex gap-2 py-1 text-ink-soft"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-orange-500" />{r}</li>)}
          </ul>
        )}
        {result.alternativeSlots.length > 0 && (
          <Notice className="mx-auto mt-4 max-w-lg text-left">These times are still free that day: {result.alternativeSlots.map((s) => `${s.label} (${to12h(s.start)} to ${to12h(s.end)})`).join(', ')}. We will offer you one of them.</Notice>
        )}
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {dec !== 'rejected' ? <Link to={`/customer/orders/${result.order.id}`} className="btn btn-primary">Follow this order</Link> : <button className="btn btn-primary" onClick={() => { setResult(null); idemKey.current = crypto.randomUUID(); setStepIdx(0); }}>Change booking</button>}
          <Link to="/customer/dashboard" className="btn btn-ghost">Go to my account</Link>
        </div>
      </div>
    );
  }

  return (
    <div ref={topRef} className="scroll-mt-28">
      {/* step indicator, like a cycle progress bar */}
      <ol className="mb-8 grid grid-cols-3 gap-2">
        {steps.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i > stepIdx && !canNext.slice(0, i).every(Boolean)} onClick={() => goStep(i)} className="group w-full text-left disabled:cursor-not-allowed">
              <span className={cn('block h-1.5 rounded-full transition-colors', i <= stepIdx ? 'bg-teal-600' : 'bg-line')} />
              <span className={cn('mt-2 flex items-center gap-2 text-sm font-semibold', i === stepIdx ? 'text-ink' : 'text-ink-mute')}>
                <span className={cn('grid size-6 place-items-center rounded-full font-mono text-[11px]', i < stepIdx ? 'bg-teal-700 text-white' : i === stepIdx ? 'bg-orange-400 text-teal-950' : 'bg-suds text-ink-mute')}>{i < stepIdx ? <Check className="size-3.5" /> : i + 1}</span>
                {s}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          {stepIdx === 0 && (
            <section aria-labelledby="s1">
              <h2 id="s1" className="text-2xl font-bold">What needs washing?</h2>
              <p className="mt-1 text-ink-soft">Choose one or more services. A rough amount is fine. We will check when it gets to us.</p>
              <div className="mt-6 grid gap-3">
                {services.map((s) => {
                  const on = d.lines[s.id] !== undefined;
                  const unit = PRICING_UNIT_LABEL[s.pricingMethod];
                  return (
                    <div key={s.id} className={cn('rounded-3xl p-4 ring-1 transition sm:p-5', on ? 'bg-suds ring-teal-300' : 'bg-white ring-line hover:ring-teal-200')}>
                      <div className="flex items-start gap-4">
                        <button type="button" onClick={() => toggle(s)} aria-pressed={on} className="flex flex-1 items-start gap-4 text-left">
                          <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl transition', on ? 'bg-teal-700 text-white' : 'bg-suds text-teal-700')}><CareSymbol kind={s.symbols[0]} className="size-7" /></span>
                          <span className="flex-1">
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="font-display text-lg font-bold">{s.name}</span>
                              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-mute">{s.unitPriceKobo === null ? unit.per : `${formatNaira(s.unitPriceKobo)} ${unit.per}`}</span>
                            </span>
                            <span className="mt-0.5 block text-[15px] text-ink-soft">{s.summary}</span>
                          </span>
                          <span className={cn('mt-1 grid size-6 shrink-0 place-items-center rounded-full ring-2 transition', on ? 'bg-orange-400 text-teal-950 ring-orange-400' : 'ring-line')}>{on && <Check className="size-4" />}</span>
                        </button>
                      </div>
                      {on && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-teal-100 pt-4 sm:pl-16">
                          <span className="text-sm font-semibold text-ink-soft">{s.pricingMethod === 'per_kg' ? 'Roughly how heavy?' : `How many ${unit.unit}s?`}</span>
                          <Stepper value={d.lines[s.id]} onChange={(v) => setD((p) => ({ ...p, lines: { ...p.lines, [s.id]: v } }))} min={step(s)} stepBy={step(s)} unit={s.pricingMethod === 'per_kg' ? 'kg' : unit.unit + 's'} />
                          {s.pricingMethod === 'per_kg' && <span className="w-full text-xs text-ink-mute">Tip: a full laundry bag is about 4 to 6 kg.</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {settings.pricing.express.enabled && (
                  <label className={cn('flex cursor-pointer gap-3 rounded-3xl p-4 ring-1', d.express ? 'bg-orange-50 ring-orange-300' : 'bg-white ring-line')}>
                    <input type="checkbox" className="mt-1 size-5 accent-[#dd7d2a]" checked={d.express} onChange={(e) => set('express', e.target.checked)} />
                    <span><span className="flex items-center gap-1.5 font-semibold"><Sparkles className="size-4 text-orange-500" />Express</span><span className="text-sm text-ink-soft">We do it first. It costs a little extra.</span>{d.express && expressBlocked.length > 0 && <span className="mt-1 block text-sm font-semibold text-orange-700">Not available for {expressBlocked.map((s) => s.name).join(', ')}.</span>}</span>
                  </label>
                )}
                <label className={cn('flex cursor-pointer gap-3 rounded-3xl p-4 ring-1', d.specialGarments ? 'bg-suds ring-teal-300' : 'bg-white ring-line')}>
                  <input type="checkbox" className="mt-1 size-5 accent-[#1a6a64]" checked={d.specialGarments} onChange={(e) => set('specialGarments', e.target.checked)} />
                  <span><span className="font-semibold">I have special clothes</span><span className="block text-sm text-ink-soft">Like wedding clothes, beads, leather or very soft fabrics.</span></span>
                </label>
              </div>
            </section>
          )}

          {stepIdx === 1 && (
            <section aria-labelledby="s2">
              <h2 id="s2" className="text-2xl font-bold">Pickup or drop off?</h2>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {FULFIL.map((f) => (
                  <label key={f.id} className={cn('cursor-pointer rounded-3xl p-5 ring-1 transition', d.fulfilment === f.id ? 'bg-suds ring-2 ring-teal-500' : 'bg-white ring-line hover:ring-teal-200')}>
                    <input type="radio" name="fulfilment" className="sr-only" checked={d.fulfilment === f.id} onChange={() => set('fulfilment', f.id)} />
                    <f.icon className={cn('size-7', d.fulfilment === f.id ? 'text-teal-700' : 'text-ink-mute')} />
                    <div className="mt-3 font-display text-lg font-bold">{f.label}</div>
                    <div className="mt-1 text-sm text-ink-soft">{f.body}</div>
                  </label>
                ))}
              </div>

              {needsPickup ? (
                <div className="mt-8 grid gap-5">
                  {saved.length > 0 && (
                    <div>
                      <span className="label">Your saved addresses</span>
                      <div className="flex flex-wrap gap-2">
                        {saved.map((a) => {
                          const on = a.line === d.addressLine;
                          return (
                            <button key={a.id} type="button" onClick={() => setD((p) => ({ ...p, addressLine: a.line, landmark: a.landmark ?? '', areaId: a.areaId ?? '' }))} className={cn('rounded-2xl px-4 py-2.5 text-left text-sm ring-1 transition', on ? 'bg-teal-700 text-white ring-teal-700' : 'bg-white ring-line hover:ring-teal-300')}>
                              <span className="block font-semibold">{a.label}</span>
                              <span className={cn('block max-w-56 truncate', on ? 'text-teal-100' : 'text-ink-mute')}>{a.line}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="grid gap-5 sm:grid-cols-2">
                    <label className="block">
                      <span className="label">Area</span>
                      <select className="field" value={d.areaId} onChange={(e) => set('areaId', e.target.value)}>
                        {settings.areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                        <option value="">My area is not listed</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="label">Nearest landmark <span className="font-normal text-ink-mute">(optional)</span></span>
                      <input className="field" value={d.landmark} onChange={(e) => set('landmark', e.target.value)} placeholder="e.g. opposite the mosque" />
                    </label>
                  </div>
                  {d.areaId === '' && <Notice tone="warn">No problem. We will check your address and tell you if we can come.</Notice>}
                  <label className="block">
                    <span className="label">Pickup address</span>
                    <input className="field" value={d.addressLine} onChange={(e) => set('addressLine', e.target.value)} placeholder="House number, street" autoComplete="street-address" />
                  </label>
                  {user && d.addressLine.trim().length >= 5 && !matchesSaved && saved.length < 10 && (
                    <label className="-mt-2 flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" className="size-4 accent-[#1a6a64]" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />Save this address for next time</label>
                  )}
                  <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
                    <label className="block">
                      <span className="label">Pickup date</span>
                      <input type="date" className="field" value={d.date} min={lagosDate(0)} max={lagosDate(30)} onChange={(e) => set('date', e.target.value)} />
                    </label>
                    <fieldset>
                      <legend className="label">Time slot</legend>
                      <div className="grid grid-cols-3 gap-2">
                        {settings.slots.map((s) => (
                          <label key={s.id} className={cn('cursor-pointer rounded-2xl px-3 py-2.5 text-center ring-1 transition', d.slotId === s.id ? 'bg-teal-700 text-white ring-teal-700' : 'bg-white ring-line hover:ring-teal-300')}>
                            <input type="radio" name="slot" className="sr-only" checked={d.slotId === s.id} onChange={() => set('slotId', s.id)} />
                            <div className="text-sm font-semibold">{s.label}</div>
                            <div className={cn('text-xs', d.slotId === s.id ? 'text-teal-100' : 'text-ink-mute')}>{to12h(s.start)} to {to12h(s.end)}</div>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                </div>
              ) : (
                <Notice className="mt-8">Bring your clothes to <strong>{settings.branches[0].address}, {settings.branches[0].city}</strong>. Tell us your order number and we will weigh them with you.</Notice>
              )}
            </section>
          )}

          {stepIdx === 2 && (
            <section aria-labelledby="s3">
              <h2 id="s3" className="text-2xl font-bold">Anything we should know?</h2>
              <label className="mt-6 block">
                <span className="label">Special instructions <span className="font-normal text-ink-mute">(optional)</span></span>
                <textarea className="field min-h-28" maxLength={1000} value={d.instructions} onChange={(e) => set('instructions', e.target.value)} placeholder="For example: remove a stain, use softener, fold or hang" />
              </label>
              <div className="mt-6 rounded-3xl bg-white p-5 ring-1 ring-line">
                <h3 className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-ink-mute">Summary</h3>
                <dl className="mt-3 grid gap-2 text-[15px]">
                  <div className="flex justify-between gap-4"><dt className="text-ink-soft">Services</dt><dd className="text-right font-semibold">{selected.map((s) => `${s.name} (${d.lines[s.id]}${s.pricingMethod === 'per_kg' ? ' kg' : ''})`).join(', ')}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-ink-soft">Pickup or drop off</dt><dd className="font-semibold">{FULFIL.find((f) => f.id === d.fulfilment)!.label}</dd></div>
                  {needsPickup && <div className="flex justify-between gap-4"><dt className="text-ink-soft">Pickup</dt><dd className="text-right font-semibold">{d.date} · {settings.slots.find((s) => s.id === d.slotId)?.label}<br /><span className="font-normal text-ink-soft">{d.addressLine}</span></dd></div>}
                  {d.express && <div className="flex justify-between"><dt className="text-ink-soft">Express</dt><dd className="font-semibold">Yes</dd></div>}
                </dl>
              </div>
              {!user && <Notice className="mt-5">You need to sign in or create an account to book. We will keep your booking while you do.</Notice>}
              {submitError && <Notice tone="error" className="mt-5">{submitError}</Notice>}
            </section>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
            {stepIdx > 0 ? <button type="button" className="btn btn-ghost" onClick={() => goStep(stepIdx - 1)}><ArrowLeft className="size-4" />Back</button> : <span />}
            {stepIdx < 2 ? (
              <button type="button" className="btn btn-primary px-7" disabled={!canNext[stepIdx]} onClick={() => goStep(stepIdx + 1)}>Continue <ArrowRight className="size-4" /></button>
            ) : (
              <button type="button" className="btn btn-accent px-7 py-3.5 text-base" disabled={submitting || !canNext.every(Boolean)} onClick={submit}>
                {submitting ? <><Spinner />Sending...</> : user ? <>Book now <ArrowRight className="size-5" /></> : <>Sign in to book <ArrowRight className="size-5" /></>}
              </button>
            )}
          </div>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          {submitting ? (
            <div className="rounded-[30px] bg-white p-8 text-center shadow-soft ring-1 ring-line">
              <Porthole spin="fast" className="mx-auto w-48" />
              <p className="mt-5 font-mono text-sm font-bold uppercase tracking-wider text-teal-700">Checking your booking...</p>
            </div>
          ) : (
            <EstimateDisplay est={est} error={estError} services={services} />
          )}
        </aside>
      </div>
    </div>
  );
}
