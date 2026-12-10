import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { AtlasStats, Category } from '@atlas/shared';
import { CategoryBars } from './CategoryBars';
import { Leaderboard } from './Leaderboard';
import { RegionSplit } from './RegionSplit';
import { TimelineChart } from './TimelineChart';

interface Props {
  readonly stats: AtlasStats | null;
  readonly loading: boolean;
  readonly activeCategory: Category | undefined;
  readonly onSelectCategory: (category: Category | undefined) => void;
  readonly onOpenEntry: (slug: string) => void;
}

function Tile({ title, note, className = '', children, index }: {
  title: string;
  note?: string;
  className?: string;
  children: ReactNode;
  index: number;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.7, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className={`card flex flex-col p-6 sm:p-7 ${className}`}
    >
      <header className="mb-6 flex items-baseline justify-between gap-4">
        <h3 className="display text-2xl">{title}</h3>
        {note && <p className="eyebrow text-right">{note}</p>}
      </header>
      <div className="flex-1">{children}</div>
    </motion.article>
  );
}

function Skeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-6" aria-busy="true" aria-label="Loading charts">
      {['lg:col-span-4 h-80', 'lg:col-span-2 h-80', 'lg:col-span-3 h-64', 'lg:col-span-3 h-64'].map((cls, i) => (
        <div key={`${cls}-${i}`} className={`card animate-pulse ${cls}`} />
      ))}
    </div>
  );
}

export function Landscape({ stats, loading, activeCategory, onSelectCategory, onOpenEntry }: Props) {
  return (
    <section id="landscape" className="container-x scroll-mt-20 pt-16">
      <div className="mb-10 grid gap-4 md:grid-cols-[auto_1fr] md:items-end md:gap-16">
        <p className="eyebrow">01 — The landscape</p>
        <h2 className="display max-w-3xl text-4xl sm:text-5xl">
          Where progress clustered, <span className="italic text-fg-muted">and when it accelerated.</span>
        </h2>
      </div>

      {loading && !stats ? (
        <Skeleton />
      ) : stats ? (
        <div className="grid gap-4 lg:grid-cols-6">
          <Tile title="Milestones per year" note="Hover or use ← →" className="lg:col-span-4" index={0}>
            <TimelineChart data={stats.byYear} />
            <p className="mt-3 text-xs text-fg-subtle">
              Counts reflect curated entries, not all AI activity; the latest year is partial.
            </p>
          </Tile>
          <Tile title="By category" note="Click to filter" className="lg:col-span-2" index={1}>
            <CategoryBars data={stats.byCategory} active={activeCategory} onSelect={onSelectCategory} />
          </Tile>
          <Tile title="Where it happened" note="Share by region" className="lg:col-span-3" index={2}>
            <RegionSplit data={stats.byRegion} />
          </Tile>
          <Tile title="Community favourites" note="Most voted" className="lg:col-span-3" index={3}>
            <Leaderboard leaders={stats.topVoted} onOpen={onOpenEntry} />
          </Tile>
        </div>
      ) : (
        <p className="card p-8 text-fg-muted">Statistics are unavailable right now.</p>
      )}
    </section>
  );
}
