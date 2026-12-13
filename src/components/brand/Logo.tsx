import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

export function Logo({ className, light = false, compact = false }: { className?: string; light?: boolean; compact?: boolean }) {
  return (
    <Link to="/" className={cn('group inline-flex items-center gap-2.5', className)} aria-label="Pristine Laundry home">
      <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-white shadow-soft ring-1 ring-line transition-transform duration-500 group-hover:rotate-[24deg]">
        <img src="/brand/pristine-logo.png" alt="" width={44} height={44} className="size-11 rounded-full" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className={cn('block font-display text-[19px] font-extrabold tracking-tight', light ? 'text-white' : 'text-ink')}>Pristine</span>
          <span className={cn('mt-0.5 block font-mono text-[10px] font-bold uppercase tracking-[0.32em]', light ? 'text-orange-300' : 'text-teal-700')}>Laundry</span>
        </span>
      )}
    </Link>
  );
}
