import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  SEED_ENTRIES,
  computeStats,
  matchesSearch,
  parseEntryQuery,
  queryEntries,
  slugSchema,
} from '../src';
import type { Entry, EntryQuery } from '../src';

const entries: Entry[] = SEED_ENTRIES.map((e, i) => ({ ...e, votes: i % 4 }));
const baseQuery: EntryQuery = { sort: 'recent', limit: 100, offset: 0 };

describe('seed data', () => {
  it('has unique, valid slugs', () => {
    const slugs = SEED_ENTRIES.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    slugs.forEach((slug) => expect(slugSchema.safeParse(slug).success).toBe(true));
  });

  it('has plausible dates and coordinates', () => {
    SEED_ENTRIES.forEach((e) => {
      expect(e.month).toBeGreaterThanOrEqual(1);
      expect(e.month).toBeLessThanOrEqual(12);
      expect(Math.abs(e.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(e.lng)).toBeLessThanOrEqual(180);
      expect(e.url).toMatch(/^https:\/\//);
    });
  });

  it('covers every category', () => {
    const used = new Set(SEED_ENTRIES.map((e) => e.category));
    CATEGORIES.forEach((c) => expect(used.has(c)).toBe(true));
  });
});

describe('parseEntryQuery', () => {
  it('applies defaults', () => {
    const result = parseEntryQuery({});
    expect(result).toEqual({ ok: true, query: { sort: 'recent', limit: 60, offset: 0 } });
  });

  it('coerces numbers and trims empty search to undefined', () => {
    const result = parseEntryQuery({ limit: '5', offset: '2', q: '   ', category: 'policy' });
    expect(result.ok && result.query).toMatchObject({ limit: 5, offset: 2, q: undefined, category: 'policy' });
  });

  it.each([
    [{ category: 'nope' }, 'category'],
    [{ sort: 'random' }, 'sort'],
    [{ limit: '0' }, 'limit'],
    [{ limit: '1000' }, 'limit'],
    [{ offset: '-1' }, 'offset'],
    [{ q: 'x'.repeat(81) }, 'q'],
  ])('rejects invalid input %o', (input, field) => {
    const result = parseEntryQuery(input as Record<string, string>);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain(field);
  });
});

describe('matchesSearch', () => {
  const alphafold = entries.find((e) => e.slug === 'alphafold-2')!;

  it('matches across title, org, city and tags, ignoring case and accents', () => {
    expect(matchesSearch(alphafold, 'ALPHAFOLD')).toBe(true);
    expect(matchesSearch(alphafold, 'deepmind london')).toBe(true);
    expect(matchesSearch(alphafold, 'prótein')).toBe(true);
    expect(matchesSearch(alphafold, '')).toBe(true);
  });

  it('requires every term to match', () => {
    expect(matchesSearch(alphafold, 'deepmind paris')).toBe(false);
  });
});

describe('queryEntries', () => {
  it('filters by category', () => {
    const page = queryEntries(entries, { ...baseQuery, category: 'policy' });
    expect(page.total).toBeGreaterThan(0);
    page.entries.forEach((e) => expect(e.category).toBe('policy'));
  });

  it('sorts by recency and by age', () => {
    const recent = queryEntries(entries, baseQuery).entries;
    const oldest = queryEntries(entries, { ...baseQuery, sort: 'oldest' }).entries;
    expect(recent[0]!.year).toBeGreaterThanOrEqual(recent.at(-1)!.year);
    expect(oldest[0]!.slug).toBe('attention-is-all-you-need');
  });

  it('sorts by votes', () => {
    const popular = queryEntries(entries, { ...baseQuery, sort: 'popular' }).entries;
    expect(popular[0]!.votes).toBe(3);
  });

  it('paginates while reporting the full total', () => {
    const page = queryEntries(entries, { ...baseQuery, limit: 5, offset: 5 });
    expect(page.entries).toHaveLength(5);
    expect(page.total).toBe(entries.length);
  });

  it('does not mutate its input', () => {
    const before = entries.map((e) => e.slug);
    queryEntries(entries, { ...baseQuery, sort: 'oldest' });
    expect(entries.map((e) => e.slug)).toEqual(before);
  });
});

describe('computeStats', () => {
  const stats = computeStats(entries);

  it('totals entries and votes', () => {
    expect(stats.total).toBe(entries.length);
    expect(stats.totalVotes).toBe(entries.reduce((s, e) => s + e.votes, 0));
  });

  it('returns a continuous year series with counts summing to the total', () => {
    const years = stats.byYear.map((y) => y.year);
    years.slice(1).forEach((year, i) => expect(year).toBe(years[i]! + 1));
    expect(stats.byYear.reduce((s, y) => s + y.count, 0)).toBe(entries.length);
  });

  it('groups locations by city with distinct organisations', () => {
    const sf = stats.locations.find((l) => l.city === 'San Francisco')!;
    expect(sf.count).toBe(entries.filter((e) => e.city === 'San Francisco').length);
    expect(new Set(sf.orgs).size).toBe(sf.orgs.length);
    expect(stats.locations[0]!.count).toBeGreaterThanOrEqual(stats.locations.at(-1)!.count);
  });

  it('lists at most five voted entries, highest first', () => {
    expect(stats.topVoted.length).toBeLessThanOrEqual(5);
    expect(stats.topVoted[0]!.votes).toBe(3);
  });

  it('handles an empty dataset', () => {
    const empty = computeStats([]);
    expect(empty.total).toBe(0);
    expect(empty.byYear).toEqual([]);
    expect(empty.topVoted).toEqual([]);
  });
});
