import { motion } from 'motion/react';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { CATEGORY_META } from '@atlas/shared';
import type { Entry } from '@atlas/shared';
import { formatMonth } from '../../lib/format';
import { CategoryLabel } from '../ui/CategoryDot';
import { VoteButton } from './VoteButton';

interface Props {
  readonly entry: Entry;
  readonly onOpen: (entry: Entry, trigger: HTMLElement) => void;
}

export function EntryCard({ entry, onOpen }: Props) {
  const color = CATEGORY_META[entry.category].color;
  const featured = entry.featured;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`card group relative flex flex-col overflow-hidden p-6 transition-colors hover:bg-card-hover ${
        featured ? 'sm:col-span-2 lg:row-span-2' : ''
      }`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-25"
        style={{ backgroundColor: color }}
      />
      <div className="flex items-center justify-between gap-3">
        <CategoryLabel category={entry.category} />
        <time className="font-mono text-xs text-fg-subtle" dateTime={`${entry.year}-${String(entry.month).padStart(2, '0')}`}>
          {formatMonth(entry.year, entry.month)}
        </time>
      </div>

      <h3 className={`display mt-5 ${featured ? 'text-4xl sm:text-5xl lg:text-6xl' : 'text-2xl'}`}>
        <button
          type="button"
          className="text-left after:absolute after:inset-0 after:rounded-3xl after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-accent"
          aria-haspopup="dialog"
          onClick={(event) => onOpen(entry, event.currentTarget)}
        >
          {entry.title}
        </button>
      </h3>
      <p className="mt-2 text-sm text-fg-muted">{entry.org}</p>
      <p className={`mt-4 text-sm leading-relaxed text-fg-muted ${featured ? 'max-w-md text-base' : 'line-clamp-3'}`}>
        {featured ? entry.body : entry.summary}
      </p>

      {featured && (
        <p
          aria-hidden
          className="display mt-auto select-none pt-8 text-[clamp(5rem,9vw,8.5rem)] leading-none tabular-nums"
          style={{ color: color, opacity: 0.16 }}
        >
          {entry.year}
        </p>
      )}

      <div className={`relative z-10 flex items-center justify-between gap-3 pt-6 ${featured ? '' : 'mt-auto'}`}>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fg-subtle">
          <MapPin size={13} aria-hidden />
          <span className="truncate">{entry.city}</span>
        </span>
        <span className="flex items-center gap-2">
          <VoteButton entry={entry} size="sm" />
          <span className="grid size-8 place-items-center rounded-full border border-line text-fg-muted transition-all group-hover:rotate-45 group-hover:border-fg group-hover:text-fg" aria-hidden>
            <ArrowUpRight size={14} />
          </span>
        </span>
      </div>
    </motion.article>
  );
}
