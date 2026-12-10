import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useRef } from 'react';
import { formatCount } from '../../lib/format';

/** Counts up to `value` once the number scrolls into view, and animates later changes. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const count = useMotionValue(0);
  const text = useTransform(count, (latest) => formatCount(Math.round(latest)));

  useEffect(() => {
    if (!inView) return undefined;
    if (reduced) {
      count.jump(value);
      return undefined;
    }
    const controls = animate(count, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [count, value, inView, reduced]);

  return (
    <motion.span ref={ref} className={className} aria-label={formatCount(value)}>
      {text}
    </motion.span>
  );
}
