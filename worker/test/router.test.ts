import { describe, expect, it, vi } from 'vitest';
import { SEED_ENTRIES } from '@atlas/shared';
import type { ApiEnvelope, AtlasStats, Entry, EntryPage, VoteResult } from '@atlas/shared';
import { MemoryEntryRepository } from '../src/memoryRepository';
import { handleRequest } from '../src/router';
import type { RouterDeps } from '../src/router';
import { buildWhere, rowToEntry } from '../src/d1Repository';
import { parseAllowedOrigins } from '../src/http';
import { utcDay, voterHash, voterKey } from '../src/voter';

const ORIGIN = 'http://localhost:5173';
const entries: Entry[] = SEED_ENTRIES.map((e) => ({ ...e, votes: 0 }));

function makeDeps(overrides: Partial<RouterDeps> = {}): RouterDeps {
  return {
    repo: new MemoryEntryRepository(entries),
    allowedOrigins: [ORIGIN],
    voteSalt: 'test-salt',
    now: () => new Date('2026-12-10T12:00:00Z'),
    ...overrides,
  };
}

async function call<T>(path: string, init: RequestInit = {}, deps = makeDeps()) {
  const response = await handleRequest(new Request(`https://api.test${path}`, init), deps);
  const body = response.status === 204 || response.status === 403 && !response.headers.get('Content-Type')
    ? null
    : ((await response.json()) as ApiEnvelope<T>);
  return { response, body };
}

const voteInit = (ip = '203.0.113.7'): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, Origin: ORIGIN },
  body: '{}',
});

describe('GET /api/entries', () => {
  it('lists entries in the success envelope', async () => {
    const { response, body } = await call<EntryPage>('/api/entries');
    expect(response.status).toBe(200);
    expect(body?.success).toBe(true);
    expect(body?.data?.total).toBe(entries.length);
    expect(response.headers.get('Cache-Control')).toContain('max-age');
  });

  it('filters by category and search', async () => {
    const { body } = await call<EntryPage>('/api/entries?category=research&q=alphafold');
    expect(body?.data?.entries.map((e) => e.slug).sort()).toEqual(['alphafold-2', 'alphafold-3']);
  });

  it('rejects invalid parameters with 400', async () => {
    const { response, body } = await call('/api/entries?category=unknown');
    expect(response.status).toBe(400);
    expect(body).toMatchObject({ success: false, data: null });
    expect(body?.error).toContain('category');
  });
});

describe('GET /api/entries/:slug', () => {
  it('returns one entry', async () => {
    const { body } = await call<Entry>('/api/entries/chatgpt');
    expect(body?.data?.title).toBe('ChatGPT');
  });

  it('returns 404 for unknown entries and 400 for malformed slugs', async () => {
    expect((await call('/api/entries/does-not-exist')).response.status).toBe(404);
    expect((await call('/api/entries/Bad%20Slug')).response.status).toBe(400);
    expect((await call('/api/entries/%E0')).response.status).toBe(400);
  });
});

describe('GET /api/stats', () => {
  it('returns aggregated statistics', async () => {
    const { body } = await call<AtlasStats>('/api/stats');
    expect(body?.data?.total).toBe(entries.length);
    expect(body?.data?.byCategory).toHaveLength(7);
    expect(body?.data?.locations.length).toBeGreaterThan(5);
  });
});

describe('POST /api/entries/:slug/vote', () => {
  it('accepts one vote per visitor per day', async () => {
    const deps = makeDeps();
    const first = await call<VoteResult>('/api/entries/gpt-4/vote', voteInit(), deps);
    expect(first.response.status).toBe(201);
    expect(first.body?.data).toEqual({ slug: 'gpt-4', votes: 1, accepted: true });

    const again = await call<VoteResult>('/api/entries/gpt-4/vote', voteInit(), deps);
    expect(again.response.status).toBe(200);
    expect(again.body?.data).toEqual({ slug: 'gpt-4', votes: 1, accepted: false });

    const other = await call<VoteResult>('/api/entries/gpt-4/vote', voteInit('198.51.100.1'), deps);
    expect(other.body?.data?.votes).toBe(2);
  });

  it('returns 404 for unknown entries', async () => {
    expect((await call('/api/entries/nope/vote', voteInit())).response.status).toBe(404);
  });

  it('requires a JSON content type and an allowed origin', async () => {
    const noJson = await call('/api/entries/gpt-4/vote', { method: 'POST' });
    expect(noJson.response.status).toBe(415);
    const badOrigin = await call('/api/entries/gpt-4/vote', {
      ...voteInit(),
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    });
    expect(badOrigin.response.status).toBe(403);
  });

  it('is disabled when no salt is configured', async () => {
    const { response } = await call('/api/entries/gpt-4/vote', voteInit(), makeDeps({ voteSalt: undefined }));
    expect(response.status).toBe(503);
  });

  it('honours the rate limiter', async () => {
    const limiter = { limit: vi.fn().mockResolvedValue({ success: false }) };
    const { response } = await call('/api/entries/gpt-4/vote', voteInit(), makeDeps({ rateLimiter: limiter }));
    expect(response.status).toBe(429);
    expect(limiter.limit).toHaveBeenCalledWith({ key: 'vote:203.0.113.7' });
  });
});

describe('routing, CORS and errors', () => {
  it('answers health checks', async () => {
    expect((await call('/api/health')).body?.data).toEqual({ status: 'ok' });
  });

  it('returns 404 for unknown routes and 405 for wrong methods', async () => {
    expect((await call('/api/nothing')).response.status).toBe(404);
    const wrong = await call('/api/stats', { method: 'DELETE' });
    expect(wrong.response.status).toBe(405);
    expect(wrong.response.headers.get('Allow')).toBe('GET');
  });

  it('adds CORS headers only for allowed origins', async () => {
    const allowed = await call('/api/health', { headers: { Origin: ORIGIN } });
    expect(allowed.response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    const denied = await call('/api/health', { headers: { Origin: 'https://evil.example' } });
    expect(denied.response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('handles preflight requests', async () => {
    const ok = await call('/api/entries/gpt-4/vote', { method: 'OPTIONS', headers: { Origin: ORIGIN } });
    expect(ok.response.status).toBe(204);
    expect(ok.response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    const no = await call('/api/health', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } });
    expect(no.response.status).toBe(403);
  });

  it('hides internal errors behind a generic 500', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const repo = new MemoryEntryRepository(entries);
    repo.stats = () => Promise.reject(new Error('database exploded'));
    const { response, body } = await call('/api/stats', {}, makeDeps({ repo }));
    expect(response.status).toBe(500);
    expect(body?.error).not.toContain('exploded');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('D1 helpers', () => {
  it('builds parameterised, escaped search clauses', () => {
    const where = buildWhere({ category: 'models', q: 'GPT 100%_', sort: 'recent', limit: 10, offset: 0 });
    expect(where.sql).toBe("WHERE category = ? AND search_text LIKE ? ESCAPE '\\' AND search_text LIKE ? ESCAPE '\\'");
    expect(where.params).toEqual(['models', '%gpt%', '%100\\%\\_%']);
    expect(buildWhere({ sort: 'recent', limit: 10, offset: 0 })).toEqual({ sql: '', params: [] });
  });

  it('maps rows defensively', () => {
    const entry = rowToEntry({
      ...entries[0]!,
      tags: 'not json',
      category: 'bogus',
      region: 'Atlantis',
      featured: 1,
      votes: 4,
    });
    expect(entry).toMatchObject({ tags: [], category: 'models', region: 'North America', featured: true, votes: 4 });
  });
});

describe('utilities', () => {
  it('parses allowed origins', () => {
    expect(parseAllowedOrigins(' https://a.dev/, https://b.dev ,')).toEqual(['https://a.dev', 'https://b.dev']);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });

  it('groups IPv6 voters by /64 prefix and keeps IPv4 as-is', () => {
    expect(voterKey('203.0.113.7')).toBe('203.0.113.7');
    expect(voterKey('2001:db8:abcd:12:1::1')).toBe('2001:db8:abcd:12::/64');
    expect(voterKey('2001:0db8:abcd:0012:ffff:ffff:ffff:ffff')).toBe('2001:db8:abcd:12::/64');
    expect(voterKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
  });

  it('counts rotating IPv6 addresses in one /64 as a single voter', async () => {
    const deps = makeDeps();
    await call('/api/entries/gpt-4/vote', voteInit('2001:db8:1:2::a'), deps);
    const second = await call<VoteResult>('/api/entries/gpt-4/vote', voteInit('2001:db8:1:2::b'), deps);
    expect(second.body?.data).toMatchObject({ votes: 1, accepted: false });
  });

  it('hashes voters deterministically without exposing the IP', async () => {
    const a = await voterHash('203.0.113.7', 'salt', '2026-12-10');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain('203.0');
    expect(await voterHash('203.0.113.7', 'salt', '2026-12-10')).toBe(a);
    expect(await voterHash('203.0.113.7', 'salt', '2026-12-11')).not.toBe(a);
    expect(utcDay(new Date('2026-01-02T23:59:59Z'))).toBe('2026-01-02');
  });
});
