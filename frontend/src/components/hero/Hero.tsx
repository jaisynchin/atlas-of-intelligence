import { Suspense, lazy } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, MousePointerClick } from 'lucide-react';
import type { AtlasStats, LocationStat } from '@atlas/shared';
import type { Theme } from '../../hooks/useTheme';
import { AnimatedNumber } from '../ui/AnimatedNumber';

const GlobeCanvas = lazy(() => import('../globe/GlobeCanvas'));

interface Props {
  readonly stats: AtlasStats | null;
  readonly theme: Theme;
  readonly onSelectLocation: (location: LocationStat) => void;
}

const reveal = {
  hidden: { opacity: 0, y: 28 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: 0.08 * i, duration: 0.9, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

function GlobeFallback() {
  return (
    <div className="grid h-full w-full place-items-center" aria-hidden>
      <div className="aspect-square w-[62%] animate-pulse rounded-full border border-line bg-card" />
    </div>
  );
}

export function Hero({ stats, theme, onSelectLocation }: Props) {
  const figures = [
    { label: 'Milestones', value: stats?.total ?? 0 },
    { label: 'Organisations', value: stats?.organisations ?? 0 },
    { label: 'Cities', value: stats?.locations.length ?? 0 },
    { label: 'Votes cast', value: stats?.totalVotes ?? 0 },
  ];

  return (
    <section id="top" className="grain relative overflow-hidden">
      <div className="container-x grid items-center gap-6 pb-12 pt-10 lg:min-h-[calc(100svh-4rem)] lg:pt-4 lg:grid-cols-[1.05fr_1fr] lg:pb-16">
        <div className="relative z-10">
          <motion.p variants={reveal} initial="hidden" animate="show" custom={0} className="eyebrow">
            Vol. 01 — An atlas of artificial intelligence
          </motion.p>
          <motion.h1
            variants={reveal}
            initial="hidden"
            animate="show"
            custom={1}
            className="display mt-6 text-[clamp(3rem,6.2vw,6.4rem)]"
          >
            The moments <br />
            that taught <br />
            <span className="italic text-accent">machines</span> to think.
          </motion.h1>
          <motion.p
            variants={reveal}
            initial="hidden"
            animate="show"
            custom={2}
            className="mt-8 max-w-md text-base leading-relaxed text-fg-muted sm:text-lg"
          >
            From a single paper on attention to laws, Nobel prizes and open models: a curated, living record of
            where AI happened and why it mattered.
          </motion.p>
          <motion.dl
            variants={reveal}
            initial="hidden"
            animate="show"
            custom={3}
            className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-6 sm:grid-cols-4"
          >
            {figures.map((figure) => (
              <div key={figure.label}>
                <dt className="text-[0.7rem] uppercase tracking-[0.14em] text-fg-subtle">{figure.label}</dt>
                <dd className="display mt-1 text-3xl tabular-nums">
                  <AnimatedNumber value={figure.value} />
                </dd>
              </div>
            ))}
          </motion.dl>
          <motion.a
            variants={reveal}
            initial="hidden"
            animate="show"
            custom={4}
            href="#archive"
            className="group mt-10 inline-flex items-center gap-3 rounded-full bg-fg px-6 py-3.5 text-sm font-medium text-bg transition-transform hover:-translate-y-0.5"
          >
            Explore the archive
            <ArrowDown size={16} className="transition-transform group-hover:translate-y-0.5" />
          </motion.a>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          className="relative aspect-square w-full max-w-[min(640px,calc(100svh-7rem))] justify-self-center"
        >
          {stats ? (
            <Suspense fallback={<GlobeFallback />}>
              <GlobeCanvas locations={stats.locations} theme={theme} onSelect={onSelectLocation} />
            </Suspense>
          ) : (
            <GlobeFallback />
          )}
          <p className="pointer-events-none absolute bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap text-xs text-fg-subtle">
            <MousePointerClick size={14} aria-hidden /> Drag to spin · Spike height = milestones per city
          </p>
        </motion.div>
      </div>
    </section>
  );
}
