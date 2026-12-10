import { motion } from 'motion/react';
import { CATEGORY_META } from '@atlas/shared';
import type { Category, CategoryCount } from '@atlas/shared';

interface Props {
  readonly data: readonly CategoryCount[];
  readonly active: Category | undefined;
  readonly onSelect: (category: Category | undefined) => void;
}

/** Horizontal bars per category. Clicking a bar filters the archive. */
export function CategoryBars({ data, active, onSelect }: Props) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const sorted = [...data].sort((a, b) => b.count - a.count);

  return (
    <ul className="grid gap-2.5" aria-label="Milestones by category">
      {sorted.map((item, i) => {
        const meta = CATEGORY_META[item.category];
        const isActive = active === item.category;
        const dimmed = active !== undefined && !isActive;
        return (
          <li key={item.category}>
            <button
              type="button"
              onClick={() => onSelect(isActive ? undefined : item.category)}
              aria-pressed={isActive}
              aria-label={`${meta.label}: ${item.count} milestones. ${isActive ? 'Clear filter' : 'Filter archive'}`}
              className="group grid w-full grid-cols-[7.5rem_1fr_2rem] items-center gap-3 text-left transition-opacity"
              style={{ opacity: dimmed ? 0.4 : 1 }}
            >
              <span className="truncate text-sm text-fg-muted transition-colors group-hover:text-fg">{meta.label}</span>
              <span className="relative h-7 overflow-hidden rounded-full bg-line/50">
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ backgroundColor: meta.color }}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${(item.count / max) * 100}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                />
                <span className="absolute inset-0 rounded-full ring-accent transition-[box-shadow] group-hover:ring-2" />
              </span>
              <span className="text-right font-mono text-sm tabular-nums">{item.count}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
