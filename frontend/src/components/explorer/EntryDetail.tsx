import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, ExternalLink, MapPin, X } from 'lucide-react';
import { CATEGORY_META } from '@atlas/shared';
import type { Entry } from '@atlas/shared';
import { formatMonth, hostname } from '../../lib/format';
import { useVotes } from '../../hooks/useVotes';
import { CategoryLabel } from '../ui/CategoryDot';
import { VoteButton } from './VoteButton';

interface Props {
  readonly entry: Entry | null;
  readonly related: readonly Entry[];
  readonly onClose: () => void;
  readonly onOpenRelated: (entry: Entry) => void;
}

function useDialogBehaviour(open: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return { panelRef, closeRef };
}

export function EntryDetail({ entry, related, onClose, onOpenRelated }: Props) {
  const { panelRef, closeRef } = useDialogBehaviour(entry !== null, onClose);
  const { message } = useVotes();

  return (
    <AnimatePresence>
      {entry && (
        <motion.div
          key={entry.slug}
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          <motion.div
            className="absolute inset-0 bg-black/45 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: 48, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.98 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="entry-title"
            className="relative max-h-[92svh] w-full max-w-3xl overflow-y-auto [scrollbar-width:thin] rounded-t-[2rem] border border-line bg-bg-elevated shadow-2xl sm:rounded-[2rem]"
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="h-1.5 w-full" style={{ backgroundColor: CATEGORY_META[entry.category].color }} />
            <div className="p-6 sm:p-10">
              <div className="flex items-start justify-between gap-4">
                <CategoryLabel category={entry.category} />
                <button
                  ref={closeRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close details"
                  className="-mr-2 -mt-2 grid size-10 place-items-center rounded-full text-fg-muted hover:bg-line hover:text-fg"
                >
                  <X size={20} />
                </button>
              </div>

              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.4 }}>
                <h2 id="entry-title" className="display mt-4 text-4xl sm:text-6xl">
                  {entry.title}
                </h2>
                <p className="mt-3 text-lg text-fg-muted">{entry.org}</p>

                <dl className="mt-8 grid grid-cols-2 gap-4 border-y border-line py-5 text-sm">
                  <div className="flex items-center gap-2">
                    <CalendarDays size={16} className="text-fg-subtle" aria-hidden />
                    <dt className="sr-only">Date</dt>
                    <dd>{formatMonth(entry.year, entry.month)}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin size={16} className="text-fg-subtle" aria-hidden />
                    <dt className="sr-only">Location</dt>
                    <dd>
                      {entry.city}, {entry.country}
                    </dd>
                  </div>
                </dl>

                <p className="display mt-8 text-2xl leading-snug">{entry.summary}</p>
                <p className="mt-4 text-base leading-relaxed text-fg-muted">{entry.body}</p>

                <ul className="mt-6 flex flex-wrap gap-2" aria-label="Tags">
                  {entry.tags.map((tag) => (
                    <li key={tag} className="rounded-full border border-line px-3 py-1 font-mono text-xs text-fg-muted">
                      #{tag}
                    </li>
                  ))}
                </ul>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <VoteButton entry={entry} />
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-sm font-medium text-bg transition-transform hover:-translate-y-0.5"
                  >
                    Read the source <span className="text-bg/60">{hostname(entry.url)}</span>
                    <ExternalLink size={14} aria-hidden />
                  </a>
                </div>
                {message && (
                  <p role="status" className="mt-3 text-sm text-amber-600 dark:text-amber-400">
                    {message}
                  </p>
                )}

                {related.length > 0 && (
                  <section className="mt-10">
                    <h3 className="eyebrow">More in {CATEGORY_META[entry.category].label}</h3>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                      {related.map((item) => (
                        <li key={item.slug}>
                          <button
                            type="button"
                            onClick={() => onOpenRelated(item)}
                            className="w-full rounded-2xl border border-line p-4 text-left transition-colors hover:border-line-strong hover:bg-card-hover"
                          >
                            <span className="block font-mono text-[0.68rem] text-fg-subtle">{item.year}</span>
                            <span className="mt-1 block text-sm font-medium">{item.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
