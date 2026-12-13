import type { CSSProperties } from 'react';

// Deterministic pseudo-random so bubbles look organic but render the same every time.
function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function Bubbles({ count = 8, seed = 1, className = '' }: { count?: number; seed?: number; className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {Array.from({ length: count }, (_, i) => {
        const r = (n: number) => rand(seed * 100 + i * 7 + n);
        const size = 6 + Math.round(r(1) * 26);
        const style = {
          left: `${Math.round(r(2) * 100)}%`,
          width: size,
          height: size,
          '--dur': `${18 + r(3) * 16}s`,
          '--delay': `${-r(4) * 20}s`,
          '--drift': `${Math.round((r(5) - 0.5) * 80)}px`,
        } as CSSProperties;
        return <span key={i} className="bubble" style={style} />;
      })}
    </div>
  );
}
