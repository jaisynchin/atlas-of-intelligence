import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { SearchX } from 'lucide-react';
import type { Entry } from '@atlas/shared';
import { CATEGORY_META } from '@atlas/shared';
import type { AsyncState } from '../../hooks/useAtlasData';
import type { EntryPage } from '@atlas/shared';
import type { ExplorerFilters } from '../../lib/urlState';
import { DEFAULT_FILTERS } from '../../lib/urlState';
import { pluralise } from '../../lib/format';
import { EntryCard } from './EntryCard';
import { FilterBar } from './FilterBar';

interface Props {
  readonly filters: ExplorerFilters;
  readonly onFiltersChange: (next: ExplorerFilters) => void;
  readonly result: AsyncState<EntryPage>;
  readonly onOpen: (entry: Entry, trigger: HTMLElement) => void;
}

function Summary({ filters, total }: { filters: ExplorerFilters; total: number }) {
  const parts = [
    filters.category ? `in ${CATEGORY_META[filters.category].label}` : null,
    filters.q.trim() ? `matching “${filters.q.trim()}”` : null,
  ].filter(Boolean);
  return (
    <p className="text-sm text-fg-muted" aria-live="polite">
      Showing <span className="font-medium text-fg">{pluralise(total, 'milestone')}</span>
      {parts.length > 0 && ` ${parts.join(' ')}`}
    </p>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading milestones">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className={`card h-64 animate-pulse ${i === 0 ? 'sm:col-span-2 lg:row-span-2 lg:h-auto' : ''}`} />
      ))}
    </div>
  );
}

export function Explorer({ filters, onFiltersChange, result, onOpen }: Props) {
  const entries = result.data?.entries ?? [];
  const isFiltered = Boolean(filters.category || filters.q.trim());

  return (
    <section id="archive" className="container-x scroll-mt-20 pt-28">
      <div className="mb-10 grid gap-4 md:grid-cols-[auto_1fr] md:items-end md:gap-16">
        <p className="eyebrow">02 — The archive</p>
        <h2 className="display max-w-3xl text-4xl sm:text-5xl">
          Every milestone, <span className="italic text-fg-muted">searchable and open to your vote.</span>
        </h2>
      </div>

      <div className="sticky top-16 z-30 -mx-5 mb-6 bg-bg/85 px-5 py-4 backdrop-blur-xl sm:-mx-8 sm:px-8">
        <FilterBar filters={filters} onChange={onFiltersChange} />
      </div>

      <div className="mb-5 flex min-h-6 items-center justify-between gap-4">
        {result.data && <Summary filters={filters} total={result.data.total} />}
        {result.loading && result.data && <span className="text-xs text-fg-subtle">Updating…</span>}
      </div>

      {result.error && (
        <p role="alert" className="card mb-6 border-amber-500/40 p-5 text-sm text-amber-700 dark:text-amber-300">
          {result.error}
        </p>
      )}

      {!result.data && result.loading ? (
        <GridSkeleton />
      ) : entries.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="card flex flex-col items-center gap-4 px-6 py-20 text-center"
        >
          <SearchX size={36} className="text-fg-subtle" aria-hidden />
          <p className="display text-3xl">Nothing on the map yet.</p>
          <p className="max-w-sm text-sm text-fg-muted">No milestones match these filters. Try a broader search or another category.</p>
          {isFiltered && (
            <button
              type="button"
              onClick={() => onFiltersChange({ ...DEFAULT_FILTERS, sort: filters.sort })}
              className="mt-2 rounded-full bg-fg px-5 py-2.5 text-sm font-medium text-bg"
            >
              Clear filters
            </button>
          )}
        </motion.div>
      ) : (
        <LayoutGroup>
          <motion.div
            layout
            className="grid grid-flow-row-dense auto-rows-[minmax(15rem,auto)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {entries.map((entry) => (
                <EntryCard key={entry.slug} entry={entry} onOpen={onOpen} />
              ))}
            </AnimatePresence>
          </motion.div>
        </LayoutGroup>
      )}
    </section>
  );
}
