import { z } from 'zod';
import { CATEGORIES, REGIONS, SORT_ORDERS } from './types';
import type {
  AtlasStats,
  Category,
  Entry,
  EntryPage,
  EntryQuery,
  LocationStat,
  SortOrder,
  YearCount,
} from './types';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 60;
export const MAX_SEARCH_LENGTH = 80;
export const TOP_VOTED_LIMIT = 5;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugSchema = z.string().min(1).max(80).regex(SLUG_PATTERN, 'Invalid slug');

/** Validates raw query-string values (all strings) into a typed EntryQuery. */
export const entryQuerySchema = z.object({
  category: z.enum(CATEGORIES).optional(),
  q: z
    .string()
    .trim()
    .max(MAX_SEARCH_LENGTH, `Search must be ${MAX_SEARCH_LENGTH} characters or fewer`)
    .optional()
    .transform((value) => (value ? value : undefined)),
  sort: z.enum(SORT_ORDERS).default('recent'),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

export type EntryQueryInput = z.input<typeof entryQuerySchema>;

export function parseEntryQuery(
  input: Record<string, string | undefined>,
): { ok: true; query: EntryQuery } | { ok: false; error: string } {
  const result = entryQuerySchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.join('.') || 'query';
    return { ok: false, error: `${field}: ${issue?.message ?? 'invalid value'}` };
  }
  return { ok: true, query: result.data };
}

export function normaliseSearch(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export function matchesSearch(entry: Entry, search: string): boolean {
  const needle = normaliseSearch(search);
  if (!needle) return true;
  const haystack = normaliseSearch(
    [entry.title, entry.org, entry.summary, entry.city, entry.country, ...entry.tags].join(' '),
  );
  return needle.split(/\s+/).every((term) => haystack.includes(term));
}

function dateValue(entry: Entry): number {
  return entry.year * 100 + entry.month;
}

const COMPARATORS: Record<SortOrder, (a: Entry, b: Entry) => number> = {
  recent: (a, b) => dateValue(b) - dateValue(a) || a.title.localeCompare(b.title),
  oldest: (a, b) => dateValue(a) - dateValue(b) || a.title.localeCompare(b.title),
  popular: (a, b) => b.votes - a.votes || dateValue(b) - dateValue(a),
};

/** Pure, in-memory equivalent of the API's list query. Used for offline mode and tests. */
export function queryEntries(entries: readonly Entry[], query: EntryQuery): EntryPage {
  const filtered = entries.filter(
    (entry) =>
      (!query.category || entry.category === query.category) &&
      (!query.q || matchesSearch(entry, query.q)),
  );
  const sorted = [...filtered].sort(COMPARATORS[query.sort]);
  return {
    entries: sorted.slice(query.offset, query.offset + query.limit),
    total: filtered.length,
  };
}

function countBy<K extends string | number>(
  items: readonly Entry[],
  key: (entry: Entry) => K,
): Map<K, number> {
  return items.reduce(
    (acc, item) => new Map(acc).set(key(item), (acc.get(key(item)) ?? 0) + 1),
    new Map<K, number>(),
  );
}

function dominant(categories: readonly Category[]): Category {
  const counts = categories.reduce<Record<string, number>>(
    (acc, c) => ({ ...acc, [c]: (acc[c] ?? 0) + 1 }),
    {},
  );
  return [...categories].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))[0] ?? 'models';
}

function yearCounts(group: readonly Entry[]): YearCount[] {
  const counts = countBy(group, (e) => e.year);
  return [...counts.entries()].map(([year, count]) => ({ year, count })).sort((a, b) => a.year - b.year);
}

export function computeLocations(entries: readonly Entry[]): LocationStat[] {
  const groups = entries.reduce<Record<string, readonly Entry[]>>(
    (acc, e) => ({ ...acc, [e.city]: [...(acc[e.city] ?? []), e] }),
    {},
  );
  return Object.values(groups)
    .map((group) => {
      const first = group[0]!;
      return {
        city: first.city,
        country: first.country,
        lat: first.lat,
        lng: first.lng,
        count: group.length,
        firstYear: Math.min(...group.map((e) => e.year)),
        byYear: yearCounts(group),
        orgs: [...new Set(group.map((e) => e.org))].sort(),
        dominantCategory: dominant(group.map((e) => e.category)),
      };
    })
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

/** Aggregates the dataset into the figures used by the charts and the globe. */
export function computeStats(entries: readonly Entry[]): AtlasStats {
  const byCategory = countBy(entries, (e) => e.category);
  const byYear = countBy(entries, (e) => e.year);
  const byRegion = countBy(entries, (e) => e.region);
  const years = [...byYear.keys()];
  const minYear = years.length ? Math.min(...years) : 0;
  const maxYear = years.length ? Math.max(...years) : -1;

  return {
    total: entries.length,
    organisations: new Set(entries.map((e) => e.org)).size,
    totalVotes: entries.reduce((sum, e) => sum + e.votes, 0),
    byCategory: CATEGORIES.map((category) => ({ category, count: byCategory.get(category) ?? 0 })),
    byYear: Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i).map((year) => ({
      year,
      count: byYear.get(year) ?? 0,
    })),
    byRegion: REGIONS.map((region) => ({ region, count: byRegion.get(region) ?? 0 })),
    locations: computeLocations(entries),
    topVoted: [...entries]
      .filter((e) => e.votes > 0)
      .sort(COMPARATORS.popular)
      .slice(0, TOP_VOTED_LIMIT)
      .map(({ slug, title, org, votes }) => ({ slug, title, org, votes })),
  };
}

// ---- Time-lapse helpers: derive the atlas "as of" a given year from per-city yearly counts. ----

/** Per-year counts for a city. Older API responses lack `byYear`, so fall back to the whole count at `firstYear`. */
function yearlyCounts(location: LocationStat): readonly YearCount[] {
  return location.byYear ?? [{ year: location.firstYear, count: location.count }];
}

/** Milestones in a city up to and including `year`. */
export function countAsOf(location: LocationStat, year: number): number {
  return yearlyCounts(location).reduce((sum, y) => (y.year <= year ? sum + y.count : sum), 0);
}

/** Total milestones across all cities up to and including `year`. */
export function totalAsOf(locations: readonly LocationStat[], year: number): number {
  return locations.reduce((sum, l) => sum + countAsOf(l, year), 0);
}

/** Number of cities with at least one milestone up to and including `year`. */
export function visibleCitiesAsOf(locations: readonly LocationStat[], year: number): number {
  return locations.filter((l) => countAsOf(l, year) > 0).length;
}

/** Earliest and latest milestone years, or null when there is nothing to plot. */
export function yearBounds(locations: readonly LocationStat[]): { min: number; max: number } | null {
  const years = locations.flatMap((l) => yearlyCounts(l).map((y) => y.year));
  return years.length ? { min: Math.min(...years), max: Math.max(...years) } : null;
}

/** Cities whose first milestone falls in `year`, busiest first. */
export function citiesJoinedIn(locations: readonly LocationStat[], year: number): LocationStat[] {
  return locations.filter((l) => l.firstYear === year).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}
