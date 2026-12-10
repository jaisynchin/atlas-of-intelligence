import { useState } from 'react';
import { motion } from 'motion/react';
import type { Region, RegionCount } from '@atlas/shared';

const REGION_COLORS: Record<Region, string> = {
  'North America': 'var(--fg)',
  Europe: 'var(--accent)',
  Asia: '#13a8c4',
  'Middle East': '#f2a516',
};

/** 100% stacked bar showing where milestones originated. */
export function RegionSplit({ data }: { data: readonly RegionCount[] }) {
  const total = data.reduce((sum, d) => sum + d.count, 0) || 1;
  const [hovered, setHovered] = useState<Region | null>(null);

  return (
    <div>
      <div className="flex h-14 w-full gap-1 overflow-hidden rounded-2xl" role="img" aria-label="Share of milestones by region">
        {data
          .filter((d) => d.count > 0)
          .map((d, i) => (
            <motion.div
              key={d.region}
              className="h-full first:rounded-l-2xl last:rounded-r-2xl"
              style={{ backgroundColor: REGION_COLORS[d.region], opacity: hovered && hovered !== d.region ? 0.3 : 1 }}
              initial={{ flexGrow: 0.0001 }}
              whileInView={{ flexGrow: d.count }}
              viewport={{ once: true }}
              transition={{ duration: 1.1, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
              onPointerEnter={() => setHovered(d.region)}
              onPointerLeave={() => setHovered(null)}
            />
          ))}
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        {data.map((d) => (
          <li
            key={d.region}
            onPointerEnter={() => setHovered(d.region)}
            onPointerLeave={() => setHovered(null)}
            className="flex items-baseline justify-between gap-2 border-b border-line pb-2 text-sm"
          >
            <span className="flex items-center gap-2 text-fg-muted">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: REGION_COLORS[d.region] }} aria-hidden />
              {d.region}
            </span>
            <span className="font-mono tabular-nums">{Math.round((d.count / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
