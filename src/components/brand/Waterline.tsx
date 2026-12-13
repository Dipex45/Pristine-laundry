/** A soft water line used between sections, like the water level inside a drum. */
export function Waterline({ from = '#ffffff', to = 'var(--color-suds)', flip = false }: { from?: string; to?: string; flip?: boolean }) {
  return (
    <div aria-hidden style={{ background: from }} className={flip ? 'rotate-180' : ''}>
      <svg className="waterline" viewBox="0 0 1440 48" preserveAspectRatio="none">
        <path d="M0 26 C 160 6 320 6 480 22 S 800 42 960 26 S 1280 6 1440 22 V48 H0 Z" fill={to} />
        <path d="M0 34 C 200 18 360 20 540 32 S 900 46 1080 32 S 1320 22 1440 30" fill="none" stroke="var(--color-teal-200)" strokeWidth="1.5" opacity="0.7" />
      </svg>
    </div>
  );
}
