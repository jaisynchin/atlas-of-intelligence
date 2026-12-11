import { describe, expect, it } from 'vitest';
import { MAX_NEW_ENTRIES, isAllowedSource, validateBatch, validateEntry } from '../src/entryRules';
import type { SeedEntry } from '../src/types';

const CONTEXT = { now: new Date('2026-12-14T00:00:00Z'), allowedHosts: ['example.com', 'arxiv.org'] };

function makeEntry(overrides: Partial<SeedEntry> = {}): SeedEntry {
  return {
    slug: 'example-model',
    title: 'Example Model',
    org: 'Example Lab',
    category: 'models',
    year: 2026,
    month: 11,
    summary: 'A short, factual summary of the milestone.',
    body: 'A longer factual description that is comfortably above the minimum length so that the body rule passes without trouble.',
    tags: ['llm', 'reasoning'],
    city: 'Paris',
    country: 'France',
    region: 'Europe',
    lat: 48.8566,
    lng: 2.3522,
    featured: false,
    url: 'https://www.example.com/blog/example-model',
    ...overrides,
  };
}

describe('isAllowedSource', () => {
  it('accepts https URLs on an allowed domain or its subdomains', () => {
    expect(isAllowedSource('https://example.com/a', CONTEXT.allowedHosts)).toBe(true);
    expect(isAllowedSource('https://blog.example.com/a', CONTEXT.allowedHosts)).toBe(true);
  });

  it('rejects http, look-alike hosts and malformed URLs', () => {
    expect(isAllowedSource('http://example.com/a', CONTEXT.allowedHosts)).toBe(false);
    expect(isAllowedSource('https://evilexample.com/a', CONTEXT.allowedHosts)).toBe(false);
    expect(isAllowedSource('https://example.com.evil.net/a', CONTEXT.allowedHosts)).toBe(false);
    expect(isAllowedSource('https://example.com@evil.net/a', CONTEXT.allowedHosts)).toBe(false);
    expect(isAllowedSource('not a url', CONTEXT.allowedHosts)).toBe(false);
  });
});

describe('validateEntry', () => {
  it('passes a well-formed entry', () => {
    expect(validateEntry(makeEntry(), CONTEXT)).toEqual([]);
  });

  it.each([
    ['bad slug', { slug: 'Not Kebab' }, 'slug'],
    ['unknown category', { category: 'gossip' as SeedEntry['category'] }, 'category'],
    ['month out of range', { month: 13 }, 'month'],
    ['future date', { year: 2027, month: 1 }, 'future'],
    ['year before 1950', { year: 1900 }, 'year'],
    ['short summary', { summary: 'Too short' }, 'summary'],
    ['unknown region', { region: 'Atlantis' as SeedEntry['region'] }, 'region'],
    ['latitude out of range', { lat: 120 }, 'lat'],
    ['longitude out of range', { lng: -200 }, 'lng'],
    ['no tags', { tags: [] }, 'tags'],
    ['upper-case tag', { tags: ['LLM'] }, 'tags'],
    ['featured', { featured: true }, 'featured'],
    ['source not allowed', { url: 'https://random-blog.net/post' }, 'allowed source'],
    ['blank city', { city: '  ' }, 'city'],
  ])('rejects %s', (_label, overrides, fragment) => {
    const problems = validateEntry(makeEntry(overrides), CONTEXT);
    expect(problems.join(' ')).toContain(fragment);
  });
});

describe('validateBatch', () => {
  const base = [makeEntry({ slug: 'existing', url: 'https://example.com/existing' })];

  it('accepts additions that leave existing entries untouched', () => {
    const next = [...base, makeEntry({ slug: 'new-one', url: 'https://example.com/new-one' })];
    const result = validateBatch(base, next, CONTEXT);
    expect(result.errors).toEqual([]);
    expect(result.added.map((entry) => entry.slug)).toEqual(['new-one']);
  });

  it('reports no additions when nothing changed', () => {
    expect(validateBatch(base, base, CONTEXT)).toEqual({ added: [], errors: [] });
  });

  it('rejects modified and removed existing entries', () => {
    const modified = validateBatch(base, [makeEntry({ slug: 'existing', title: 'Changed title', url: 'https://example.com/existing' })], CONTEXT);
    expect(modified.errors.join(' ')).toContain('existing entry was modified');
    expect(validateBatch(base, [], CONTEXT).errors.join(' ')).toContain('existing entry was removed');
  });

  it('rejects duplicate urls and duplicate slugs among new entries', () => {
    const next = [
      ...base,
      makeEntry({ slug: 'a', url: 'https://example.com/existing' }),
      makeEntry({ slug: 'b', url: 'https://example.com/b' }),
      makeEntry({ slug: 'b', url: 'https://example.com/b2' }),
    ];
    const errors = validateBatch(base, next, CONTEXT).errors.join(' ');
    expect(errors).toContain('a: duplicate url');
    expect(errors).toContain('b: duplicate slug');
  });

  it('caps the number of new entries per run', () => {
    const added = Array.from({ length: MAX_NEW_ENTRIES + 1 }, (_, i) => makeEntry({ slug: `new-${i}`, url: `https://example.com/new-${i}` }));
    expect(validateBatch(base, [...base, ...added], CONTEXT).errors.join(' ')).toContain('at most');
  });
});
