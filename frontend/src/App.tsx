import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { Category, Entry, LocationStat } from '@atlas/shared';
import { Landscape } from './components/charts/Landscape';
import { EntryDetail } from './components/explorer/EntryDetail';
import { Explorer } from './components/explorer/Explorer';
import { Hero } from './components/hero/Hero';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { useEntries, useStats } from './hooks/useAtlasData';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { useTheme } from './hooks/useTheme';
import { VoteProvider } from './hooks/useVotes';
import { fetchEntry } from './lib/api';
import { readFilters, writeFilters } from './lib/urlState';
import type { ExplorerFilters } from './lib/urlState';

const SEARCH_DEBOUNCE_MS = 250;
const PAGE_SIZE = 100;
const RELATED_LIMIT = 3;

function scrollToArchive() {
  document.getElementById('archive')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function replaceUrl(search: string) {
  const { pathname, hash } = window.location;
  window.history.replaceState(null, '', `${pathname}${search}${hash}`);
}

function useOpenEntry(entries: readonly Entry[]) {
  const [slug, setSlug] = useState<string | null>(() => new URLSearchParams(window.location.search).get('entry'));
  const [fetched, setFetched] = useState<Entry | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const slugRef = useRef(slug);
  slugRef.current = slug;
  const listed = slug ? entries.find((e) => e.slug === slug) ?? null : null;

  // Remember the last resolved entry so a list refresh underneath the dialog cannot blank it.
  useEffect(() => {
    if (listed) setFetched(listed);
  }, [listed]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (slug) params.set('entry', slug);
    else params.delete('entry');
    const query = params.toString();
    replaceUrl(query ? `?${query}` : '');
  }, [slug]);

  useEffect(() => {
    if (!slug || listed || fetched?.slug === slug) return undefined;
    const controller = new AbortController();
    fetchEntry(slug, controller.signal)
      .then(({ data }) => (data ? setFetched(data) : setSlug(null)))
      .catch(() => {
        if (!controller.signal.aborted) setSlug(null);
      });
    return () => controller.abort();
  }, [slug, listed, fetched]);

  const open = useCallback((entry: Entry | string, trigger?: HTMLElement) => {
    // Keep the element that opened the first dialog, so focus returns there after browsing related entries.
    if (slugRef.current === null) triggerRef.current = trigger ?? (document.activeElement as HTMLElement | null);
    setSlug(typeof entry === 'string' ? entry : entry.slug);
  }, []);

  const close = useCallback(() => {
    setSlug(null);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const entry = listed ?? (fetched?.slug === slug ? fetched : null);
  return { entry, open, close };
}

export default function App() {
  const { theme, toggle } = useTheme();
  const [filters, setFilters] = useState<ExplorerFilters>(() => readFilters(window.location.search));
  const debouncedQ = useDebouncedValue(filters.q.trim(), SEARCH_DEBOUNCE_MS);
  const stats = useStats();
  const entries = useEntries({
    category: filters.category,
    q: debouncedQ || undefined,
    sort: filters.sort,
    limit: PAGE_SIZE,
    offset: 0,
  });
  const list = useMemo(() => entries.data?.entries ?? [], [entries.data]);
  const detail = useOpenEntry(list);

  useEffect(() => {
    replaceUrl(writeFilters(filters, window.location.search));
  }, [filters]);

  const selectCategory = useCallback((category: Category | undefined) => {
    setFilters((f) => ({ ...f, category }));
    scrollToArchive();
  }, []);

  const selectLocation = useCallback((location: LocationStat) => {
    setFilters((f) => ({ ...f, category: undefined, q: location.city }));
    scrollToArchive();
  }, []);

  const related = useMemo(() => {
    const current = detail.entry;
    if (!current) return [];
    return list.filter((e) => e.category === current.category && e.slug !== current.slug).slice(0, RELATED_LIMIT);
  }, [detail.entry, list]);

  return (
    <MotionConfig reducedMotion="user">
      <VoteProvider onVoted={stats.reload}>
        <a
          href="#archive"
          className="sr-only z-50 rounded-full bg-fg px-4 py-2 text-bg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to the archive
        </a>
        <Header theme={theme} onToggleTheme={toggle} source={entries.source ?? stats.source} />
        <main>
          <Hero stats={stats.data} theme={theme} onSelectLocation={selectLocation} />
          <Landscape
            stats={stats.data}
            loading={stats.loading}
            activeCategory={filters.category}
            onSelectCategory={selectCategory}
            onOpenEntry={(slug) => detail.open(slug)}
          />
          <Explorer filters={filters} onFiltersChange={setFilters} result={entries} onOpen={detail.open} />
        </main>
        <Footer />
        <EntryDetail
          entry={detail.entry}
          related={related}
          onClose={detail.close}
          onOpenRelated={(entry) => detail.open(entry)}
        />
      </VoteProvider>
    </MotionConfig>
  );
}
