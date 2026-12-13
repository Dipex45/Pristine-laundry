import type { CareSymbol as Kind } from '@shared/catalog';

/** Garment care-label symbols, drawn to match the international laundry icon style. */
export function CareSymbol({ kind, className = 'size-7' }: { kind: Kind; className?: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      {kind === 'wash' && (
        <g {...common}>
          <path d="M4 10 L7 26 H25 L28 10" />
          <path d="M4 10 C7 13 9.5 7 13 10 C16 13 18 7 21.5 10 C24.5 13 26 8 28 10" />
          <path d="M12 19.5h8" strokeWidth={1.4} />
        </g>
      )}
      {kind === 'iron' && (
        <g {...common}>
          <path d="M5 23 H27 L25 15 C24.5 12.5 22.5 11 20 11 H12 C11 11 10 12 10 13" />
          <path d="M5 23 C5 18 8 15 13 15 H25.4" />
          <circle cx="16" cy="19" r="0.9" fill="currentColor" />
        </g>
      )}
      {kind === 'dryclean' && (
        <g {...common}>
          <circle cx="16" cy="16" r="10.5" />
          <path d="M13.5 21V11h3.2a3 3 0 0 1 0 6h-3.2" strokeWidth={1.6} />
        </g>
      )}
      {kind === 'tumble' && (
        <g {...common}>
          <rect x="5" y="5" width="22" height="22" rx="2.5" />
          <circle cx="16" cy="16" r="7.5" />
        </g>
      )}
      {kind === 'hang' && (
        <g {...common}>
          <rect x="5" y="5" width="22" height="22" rx="2.5" />
          <path d="M9 9 C12 13 20 13 23 9" />
        </g>
      )}
      {kind === 'express' && (
        <g {...common}>
          <path d="M4 10 L7 26 H25 L28 10" />
          <path d="M17.5 12 L13 19.5 H17 L15.5 24 L20 16.5 H16 Z" fill="currentColor" strokeWidth={1} />
        </g>
      )}
      {kind === 'bed' && (
        <g {...common}>
          <path d="M4 24V9M4 18h24v6M28 18v-3a3 3 0 0 0-3-3H14v6" />
          <rect x="6.5" y="12.5" width="5.5" height="4" rx="2" />
        </g>
      )}
      {kind === 'home' && (
        <g {...common}>
          <path d="M5 15 L16 6 L27 15" />
          <path d="M8 13v13h16V13" />
          <path d="M13 26v-6h6v6" />
        </g>
      )}
    </svg>
  );
}
