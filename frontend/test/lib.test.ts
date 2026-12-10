import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, castVote, fetchEntries, fetchEntry, fetchStats, toSearchParams } from '../src/lib/api';
import { formatCount, formatMonth, hostname, pluralise } from '../src/lib/format';
import { readFilters, writeFilters } from '../src/lib/urlState';
import { buildPoints, smoothPath } from '../src/components/charts/TimelineChart';

const query = { sort: 'recent', limit: 100, offset: 0 } as const;

function mockFetch(impl: () => Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(impl);
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

afterEach(() => vi.restoreAllMocks());

describe('api client', () => {
  it('returns live data from the API envelope', async () => {
    const spy = mockFetch(() => json({ success: true, data: { entries: [], total: 0 }, error: null }));
    const result = await fetchEntries({ ...query, category: 'policy', q: 'eu' });
    expect(result).toEqual({ data: { entries: [], total: 0 }, source: 'live' });
    expect(String(spy.mock.calls[0]![0])).toBe('/api/entries?sort=recent&limit=100&offset=0&category=policy&q=eu');
  });

  it('falls back to the bundled dataset when the network fails', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const entries = await fetchEntries({ ...query, category: 'policy' });
    expect(entries.source).toBe('offline');
    expect(entries.data.entries.every((e) => e.category === 'policy')).toBe(true);
    const stats = await fetchStats();
    expect(stats.source).toBe('offline');
    expect(stats.data.total).toBeGreaterThan(30);
  });

  it('falls back on server errors but surfaces client errors', async () => {
    mockFetch(() => json({ success: false, data: null, error: 'boom' }, 500));
    expect((await fetchStats()).source).toBe('offline');
    vi.restoreAllMocks();
    mockFetch(() => json({ success: false, data: null, error: 'sort: invalid' }, 400));
    await expect(fetchEntries(query)).rejects.toThrow('sort: invalid');
  });

  it('treats non-JSON responses as server failures', async () => {
    mockFetch(() => Promise.resolve(new Response('<html>', { status: 502 })));
    expect((await fetchStats()).source).toBe('offline');
  });

  it('resolves single entries, returning null for unknown slugs', async () => {
    mockFetch(() => json({ success: false, data: null, error: 'Entry not found' }, 404));
    expect((await fetchEntry('missing')).data).toBeNull();
    vi.restoreAllMocks();
    mockFetch(() => Promise.reject(new TypeError('offline')));
    expect((await fetchEntry('chatgpt')).data?.title).toBe('ChatGPT');
  });

  it('posts votes as JSON and raises ApiError on rejection', async () => {
    const spy = mockFetch(() => json({ success: true, data: { slug: 'gpt-4', votes: 3, accepted: true }, error: null }, 201));
    expect(await castVote('gpt-4')).toEqual({ slug: 'gpt-4', votes: 3, accepted: true });
    const init = spy.mock.calls[0]![1]!;
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');

    vi.restoreAllMocks();
    mockFetch(() => json({ success: false, data: null, error: 'Too many votes' }, 429));
    await expect(castVote('gpt-4')).rejects.toBeInstanceOf(ApiError);
  });

  it('omits empty query parameters', () => {
    expect(toSearchParams({ q: '', category: undefined, sort: 'popular' }).toString()).toBe('sort=popular');
  });
});

describe('url state', () => {
  it('reads valid filters and ignores invalid ones', () => {
    expect(readFilters('?category=policy&q=act&sort=popular')).toEqual({ category: 'policy', q: 'act', sort: 'popular' });
    expect(readFilters('?category=bad&sort=bad')).toEqual({ category: undefined, q: '', sort: 'recent' });
  });

  it('writes only non-default values and preserves other params', () => {
    expect(writeFilters({ category: 'models', q: ' gpt ', sort: 'recent' }, '?entry=gpt-4')).toBe('?entry=gpt-4&category=models&q=gpt');
    expect(writeFilters({ category: undefined, q: '', sort: 'recent' }, '?q=old')).toBe('');
  });
});

describe('formatting', () => {
  it('formats dates, counts, plurals and hostnames', () => {
    expect(formatMonth(2024, 8)).toBe('Aug 2024');
    expect(formatCount(1234)).toBe('1,234');
    expect(formatCount(25_000)).toBe('25K');
    expect(pluralise(1, 'milestone')).toBe('1 milestone');
    expect(pluralise(3, 'city', 'cities')).toBe('3 cities');
    expect(hostname('https://www.example.com/a')).toBe('example.com');
    expect(hostname('not a url')).toBe('not a url');
  });
});

describe('timeline geometry', () => {
  it('maps the highest count to the top of the plot and draws a path through every point', () => {
    const points = buildPoints([
      { year: 2020, count: 1 },
      { year: 2021, count: 4 },
      { year: 2022, count: 2 },
    ]);
    expect(points[1]!.y).toBeLessThan(points[0]!.y);
    expect(points[0]!.x).toBeLessThan(points[2]!.x);
    expect(smoothPath(points).match(/C /g)).toHaveLength(2);
    expect(smoothPath([])).toBe('');
  });
});
