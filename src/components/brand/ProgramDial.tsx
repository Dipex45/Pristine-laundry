import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface DialStep {
  title: string;
  short: string;
  body: string;
  detail?: string;
}

/**
 * A washing-machine program selector. Each step of the process is a position on the
 * knob; turning it (click, arrow keys, or the auto-advance) shows that step.
 */
export function ProgramDial({ steps, auto = true }: { steps: DialStep[]; auto?: boolean }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(!auto);
  const ref = useRef<HTMLDivElement>(null);
  const n = steps.length;
  const sweep = 270; // like a real program knob: a 270° arc
  const start = -135;
  const angleOf = (i: number) => start + (sweep / (n - 1)) * i;

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setActive((a) => (a + 1) % n), 6500);
    return () => clearInterval(t);
  }, [paused, n]);

  const go = (i: number) => {
    setPaused(true);
    setActive((i + n) % n);
  };

  return (
    <div ref={ref} className="grid items-center gap-10 lg:grid-cols-[minmax(0,440px)_1fr] lg:gap-16" onMouseEnter={() => setPaused(true)}>
      <div className="relative mx-auto w-full max-w-[400px]">
        {/* panel */}
        <div className="relative aspect-square rounded-[36%] bg-gradient-to-b from-white to-suds p-[9%] shadow-soft ring-1 ring-line">
          {/* tick labels */}
          {steps.map((s, i) => {
            const a = ((angleOf(i) - 90) * Math.PI) / 180;
            const r = 44;
            return (
              <button
                key={s.title}
                type="button"
                onClick={() => go(i)}
                className={cn(
                  'absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors duration-500 sm:text-[11px]',
                  i === active ? 'bg-orange-400 text-teal-950' : 'text-ink-mute hover:text-teal-700',
                )}
                style={{ left: `${50 + Math.cos(a) * r}%`, top: `${50 + Math.sin(a) * r}%` }}
                aria-label={`Step ${i + 1}: ${s.title}`}
                aria-pressed={i === active}
              >
                {String(i + 1).padStart(2, '0')}
              </button>
            );
          })}
          {/* tick marks */}
          <svg viewBox="-50 -50 100 100" className="absolute inset-[9%]" aria-hidden>
            {Array.from({ length: 28 }, (_, i) => {
              const deg = start + (sweep / 27) * i;
              const a = ((deg - 90) * Math.PI) / 180;
              const major = i % Math.round(27 / (n - 1)) === 0;
              return <line key={i} x1={Math.cos(a) * 33} y1={Math.sin(a) * 33} x2={Math.cos(a) * (major ? 28 : 30.5)} y2={Math.sin(a) * (major ? 28 : 30.5)} stroke={major ? '#1a6a64' : '#a9ddd8'} strokeWidth={major ? 1.4 : 0.8} strokeLinecap="round" />;
            })}
          </svg>
          {/* knob */}
          <div
            role="slider"
            tabIndex={0}
            aria-valuemin={1}
            aria-valuemax={n}
            aria-valuenow={active + 1}
            aria-valuetext={steps[active].title}
            aria-label="How it works. Turn to choose a step"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); go(active + 1); }
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); go(active - 1); }
            }}
            onClick={() => go(active + 1)}
            className="porthole-ring absolute inset-[24%] cursor-pointer rounded-full transition-transform duration-[1100ms] [transition-timing-function:var(--ease-out-soft)]"
            style={{ transform: `rotate(${angleOf(active)}deg)` }}
          >
            <div className="absolute inset-[10%] rounded-full bg-gradient-to-b from-white to-[#dfe7e7] shadow-[inset_0_-6px_12px_rgb(0_0_0/0.08)]" />
            <div className="absolute left-1/2 top-[8%] h-[30%] w-[9%] -translate-x-1/2 rounded-full bg-orange-400 shadow-[0_0_10px_rgb(233_149_72/0.7)]" />
          </div>
        </div>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button type="button" className="btn btn-ghost size-11 p-0" onClick={() => go(active - 1)} aria-label="Previous step"><ChevronLeft className="size-5" /></button>
          <span className="font-mono text-xs font-bold text-ink-soft">STEP {active + 1} / {n}</span>
          <button type="button" className="btn btn-ghost size-11 p-0" onClick={() => go(active + 1)} aria-label="Next step"><ChevronRight className="size-5" /></button>
        </div>
      </div>

      <div aria-live="polite" className="min-h-[220px]">
        <div key={active} className="animate-[fadeUp_.8s_cubic-bezier(.22,1,.36,1)_both]">
          <span className="eyebrow">Program {String(active + 1).padStart(2, '0')} · {steps[active].short}</span>
          <h3 className="mt-3 text-3xl font-bold sm:text-4xl">{steps[active].title}</h3>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-soft">{steps[active].body}</p>
          {steps[active].detail && <p className="mt-4 max-w-xl rounded-2xl bg-linen px-4 py-3 text-sm text-ink-soft ring-1 ring-orange-100">{steps[active].detail}</p>}
        </div>
        <ol className="mt-8 flex flex-wrap gap-2">
          {steps.map((s, i) => (
            <li key={s.title}>
              <button type="button" onClick={() => go(i)} className={cn('rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition duration-500', i === active ? 'bg-teal-700 text-white ring-teal-700' : 'bg-white text-ink-soft ring-line hover:ring-teal-300')}>
                {s.short}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}
