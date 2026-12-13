import type { ReactNode } from 'react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { EASE } from '@/components/motion/Reveal';
import { cn } from '@/lib/cn';

function Peg() {
  return (
    <span aria-hidden className="absolute -top-4 left-1/2 z-10 h-7 w-3.5 -translate-x-1/2 rounded-[4px] bg-gradient-to-b from-orange-300 to-orange-500 shadow-sm">
      <span className="absolute left-1/2 top-3 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-orange-700/50" />
    </span>
  );
}

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.16, delayChildren: 0.5 } } };
const card: Variants = {
  hidden: { opacity: 0, y: -14, rotate: -2 },
  show: { opacity: 1, y: 0, rotate: 0, transition: { duration: 1.1, ease: EASE } },
};

/** Cards pegged to a washing line: the line draws across, then each card settles onto it. */
export function Clothesline({ items, className }: { items: ReactNode[]; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={cn('relative pt-6', className)} initial={reduce ? false : 'hidden'} whileInView="show" viewport={{ once: true, amount: 0.25 }}>
      <svg aria-hidden viewBox="0 0 1200 40" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-10 w-full">
        <motion.path
          d="M0 6 Q 600 46 1200 6"
          fill="none"
          stroke="#8a9a9b"
          strokeWidth="2"
          variants={{ hidden: { pathLength: 0 }, show: { pathLength: 1, transition: { duration: 1.2, ease: EASE } } }}
        />
      </svg>
      <motion.ul variants={list} className="relative grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, i) => (
          <motion.li key={i} variants={card} className="relative origin-top pt-4" style={{ marginTop: i % 3 === 1 ? 18 : 4 }}>
            <div className="animate-sway" style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${7 + (i % 3)}s` }}>
              <Peg />
              {item}
            </div>
          </motion.li>
        ))}
      </motion.ul>
    </motion.div>
  );
}
