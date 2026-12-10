import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import type { YearCount } from '@atlas/shared';

const WIDTH = 640;
const HEIGHT = 240;
const PAD = { top: 24, right: 16, bottom: 32, left: 16 };

interface Point {
  readonly x: number;
  readonly y: number;
  readonly datum: YearCount;
}

export function buildPoints(data: readonly YearCount[]): Point[] {
  const max = Math.max(1, ...data.map((d) => d.count));
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  return data.map((datum, i) => ({
    x: PAD.left + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW),
    y: PAD.top + innerH - (datum.count / max) * innerH,
    datum,
  }));
}

/** Smooth monotone-ish path through points using cardinal-style control points. */
export function smoothPath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  return points.reduce((path, point, i) => {
    if (i === 0) return `M ${point.x} ${point.y}`;
    const prev = points[i - 1]!;
    const midX = (prev.x + point.x) / 2;
    return `${path} C ${midX} ${prev.y}, ${midX} ${point.y}, ${point.x} ${point.y}`;
  }, '');
}

/** Area chart of milestones per year with keyboard and pointer inspection. */
export function TimelineChart({ data }: { data: readonly YearCount[] }) {
  const gradientId = useId();
  const points = useMemo(() => buildPoints(data), [data]);
  const line = useMemo(() => smoothPath(points), [points]);
  const baseline = HEIGHT - PAD.bottom;
  const area = points.length ? `${line} L ${points.at(-1)!.x} ${baseline} L ${points[0]!.x} ${baseline} Z` : '';
  const peak = points.reduce<Point | undefined>((best, p) => (!best || p.datum.count > best.datum.count ? p : best), undefined);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const active = activeIndex === null ? peak : points[activeIndex];

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const nearest = points.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(points[best]!.x - x) ? i : best), 0);
    setActiveIndex(nearest);
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const current = activeIndex ?? points.indexOf(peak!);
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    setActiveIndex(Math.max(0, Math.min(points.length - 1, current + delta)));
  };

  if (points.length === 0) return <p className="text-sm text-fg-muted">No data yet.</p>;

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-4" aria-live="polite">
        <p className="display text-5xl tabular-nums">{active?.datum.count ?? 0}</p>
        <p className="text-right text-sm text-fg-muted">
          milestones in <span className="font-medium text-fg">{active?.datum.year}</span>
          {activeIndex === null && <span className="block text-xs text-fg-subtle">peak year</span>}
        </p>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full touch-none overflow-visible outline-none"
        role="img"
        aria-label={`Milestones per year from ${data[0]?.year} to ${data.at(-1)?.year}. Use arrow keys to inspect years.`}
        tabIndex={0}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setActiveIndex(null)}
        onKeyDown={onKeyDown}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={PAD.left} x2={WIDTH - PAD.right} y1={baseline} y2={baseline} stroke="var(--line)" />
        <motion.path
          d={area}
          fill={`url(#${gradientId})`}
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, delay: 0.4 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2.5}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        />
        {active && (
          <g>
            <line x1={active.x} x2={active.x} y1={PAD.top - 8} y2={baseline} stroke="var(--fg-subtle)" strokeDasharray="3 4" />
            <circle cx={active.x} cy={active.y} r={6} fill="var(--bg)" stroke="var(--accent)" strokeWidth={2.5} />
          </g>
        )}
        {points.map((p) => (
          <text
            key={p.datum.year}
            x={p.x}
            y={HEIGHT - 8}
            textAnchor="middle"
            className="fill-fg-subtle font-mono text-[11px]"
            fontWeight={p === active ? 700 : 400}
          >
            {`'${String(p.datum.year).slice(2)}`}
          </text>
        ))}
      </svg>
    </div>
  );
}
