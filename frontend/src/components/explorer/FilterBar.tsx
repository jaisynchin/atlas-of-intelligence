import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { ArrowDownUp, Search, X } from 'lucide-react';
import { CATEGORIES, CATEGORY_META } from '@atlas/shared';
import type { Category, SortOrder } from '@atlas/shared';
import type { ExplorerFilters } from '../../lib/urlState';

const SORT_LABELS: Record<SortOrder, string> = {
  recent: 'Newest first',
  oldest: 'Oldest first',
  popular: 'Most voted',
};

interface Props {
  readonly filters: ExplorerFilters;
  readonly onChange: (next: ExplorerFilters) => void;
}

function Chip({ active, onClick, color, children }: {
  active: boolean;
  onClick: () => void;
  color?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative shrink-0 rounded-full border px-4 py-2 text-sm transition-colors ${
        active ? 'border-transparent text-bg' : 'border-line text-fg-muted hover:border-line-strong hover:text-fg'
      }`}
    >
      {active && (
        <motion.span
          layoutId="chip-highlight"
          className="absolute inset-0 rounded-full bg-fg"
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">
        {color && <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
        {children}
      </span>
    </button>
  );
}

export function FilterBar({ filters, onChange }: Props) {
  const setCategory = (category: Category | undefined) => onChange({ ...filters, category });

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search milestones</span>
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <input
            type="search"
            value={filters.q}
            maxLength={80}
            onChange={(e) => onChange({ ...filters, q: e.target.value })}
            placeholder="Search by name, organisation, city or tag…"
            className="h-12 w-full rounded-full border border-line bg-card pl-11 pr-11 text-sm text-fg placeholder:text-fg-subtle focus:border-line-strong focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, q: '' })}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-fg-muted hover:bg-line hover:text-fg"
            >
              <X size={15} />
            </button>
          )}
        </label>
        <label className="relative">
          <span className="sr-only">Sort order</span>
          <ArrowDownUp size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <select
            value={filters.sort}
            onChange={(e) => onChange({ ...filters, sort: e.target.value as SortOrder })}
            className="h-12 w-full appearance-none rounded-full border border-line bg-card pl-11 pr-8 text-sm text-fg focus:border-line-strong focus:outline-none sm:w-48"
          >
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div role="group" aria-label="Filter by category" className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip active={!filters.category} onClick={() => setCategory(undefined)}>
          All
        </Chip>
        {CATEGORIES.map((category) => (
          <Chip
            key={category}
            active={filters.category === category}
            onClick={() => setCategory(filters.category === category ? undefined : category)}
            color={CATEGORY_META[category].color}
          >
            {CATEGORY_META[category].label}
          </Chip>
        ))}
      </div>
    </div>
  );
}
