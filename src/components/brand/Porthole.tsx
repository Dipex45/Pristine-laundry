import { cn } from '@/lib/cn';

const SHIRT = 'M-12 -16 L-4 -18 C-2 -14 2 -14 4 -18 L12 -16 L20 -8 L14 -2 L10 -6 L10 18 L-10 18 L-10 -6 L-14 -2 L-20 -8 Z';
const SOCK = 'M-5 -16 H5 V4 C5 6 7 8 10 9 C15 11 14 18 8 18 H-2 C-5 18 -5 15 -5 12 Z';
const DRESS = 'M-6 -18 H6 L7 -10 L16 18 H-16 L-7 -10 Z';

/**
 * The washer door: a brushed-steel ring, dark glass, and a slowly turning drum with
 * clothes tumbling inside. It is the brand's signature shape (straight from the logo).
 */
export function Porthole({ className, spin = 'slow', children }: { className?: string; spin?: 'slow' | 'fast' | 'still'; children?: React.ReactNode }) {
  const drumClass = spin === 'fast' ? 'animate-drum-fast' : spin === 'slow' ? 'animate-drum' : '';
  return (
    <div className={cn('relative aspect-square', className)}>
      {/* hinge */}
      <div aria-hidden className="absolute top-1/2 -left-[3.5%] h-[22%] w-[7%] -translate-y-1/2 rounded-l-xl porthole-ring" />
      {/* handle */}
      <div aria-hidden className="absolute top-1/2 -right-[2%] h-[16%] w-[5%] -translate-y-1/2 rounded-r-lg bg-gradient-to-b from-steel to-white shadow-md" />
      <div className="porthole-ring absolute inset-0 rounded-full p-[7%]">
        <div className="relative h-full w-full rounded-full bg-white/70 p-[3.5%] shadow-[inset_0_2px_6px_rgb(0_0_0/0.25)]">
          <div className="porthole-glass relative h-full w-full overflow-hidden rounded-full">
            <svg viewBox="-100 -100 200 200" className={cn('absolute inset-0 h-full w-full', drumClass)} aria-hidden>
              {/* drum perforations */}
              {Array.from({ length: 3 }, (_, ring) =>
                Array.from({ length: 18 + ring * 6 }, (_, i) => {
                  const n = 18 + ring * 6;
                  const r = 88 - ring * 12;
                  const a = (i / n) * Math.PI * 2 + ring * 0.2;
                  return <circle key={`${ring}-${i}`} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r={1.6} fill="rgb(255 255 255 / 0.10)" />;
                }),
              )}
              {/* drum paddles */}
              {[0, 120, 240].map((deg) => (
                <rect key={deg} x={-6} y={-96} width={12} height={20} rx={5} fill="rgb(255 255 255 / 0.10)" transform={`rotate(${deg})`} />
              ))}
              <g transform="translate(-34 26) rotate(-28) scale(1.15)"><path d={SHIRT} fill="#e99548" /><path d="M-4 -18 C-2 -14 2 -14 4 -18" stroke="#b8611c" strokeWidth="1.5" fill="none" /></g>
              <g transform="translate(36 30) rotate(40)"><path d={SOCK} fill="#f4faf9" /><rect x="-5" y="-16" width="10" height="4" fill="#74c4bd" /></g>
              <g transform="translate(18 -40) rotate(-12) scale(0.95)"><path d={DRESS} fill="#74c4bd" /><path d="M-7 -10 H7" stroke="#1a6a64" strokeWidth="2" /></g>
              <g transform="translate(-40 -30) rotate(18)">
                <rect x="-16" y="-10" width="32" height="20" rx="3" fill="#ffffff" />
                <rect x="-16" y="4" width="32" height="2.5" fill="#e99548" />
                <rect x="-16" y="-6" width="32" height="1.5" fill="#d5efec" />
              </g>
            </svg>
            {/* water */}
            <div className="absolute inset-x-[-20%] bottom-[-6%] h-[44%] animate-slosh" aria-hidden>
              <svg viewBox="0 0 200 80" preserveAspectRatio="none" className="h-full w-full">
                <path d="M0 18 C 30 6 60 6 100 16 S 170 28 200 14 V80 H0 Z" fill="rgb(116 196 189 / 0.32)" />
                <path d="M0 26 C 40 14 70 18 110 26 S 170 34 200 24 V80 H0 Z" fill="rgb(36 143 135 / 0.38)" />
              </svg>
            </div>
            {/* inner bubbles */}
            <div aria-hidden className="absolute inset-0">
              {[[22, 70, 7], [64, 62, 5], [48, 78, 9], [76, 74, 4], [34, 58, 4]].map(([l, t, s], i) => (
                <span key={i} className="absolute rounded-full border border-white/50 bg-white/10" style={{ left: `${l}%`, top: `${t}%`, width: `${s}%`, height: `${s}%` }} />
              ))}
            </div>
            <div aria-hidden className="porthole-shine absolute inset-0 rounded-full" />
            {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
