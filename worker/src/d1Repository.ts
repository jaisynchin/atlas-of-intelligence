import { CATEGORIES, REGIONS, computeStats, normaliseSearch } from '@atlas/shared';
import type { AtlasStats, Category, Entry, EntryPage, EntryQuery, Region, SortOrder, VoteResult } from '@atlas/shared';
import type { EntryRepository } from './repository';

interface EntryRow {
  slug: string;
  title: string;
  org: string;
  category: string;
  year: number;
  month: number;
  summary: string;
  body: string;
  tags: string;
  city: string;
  country: string;
  region: string;
  lat: number;
  lng: number;
  featured: number;
  url: string;
  votes: number;
}

const ENTRY_COLUMNS =
  'slug, title, org, category, year, month, summary, body, tags, city, country, region, lat, lng, featured, url, votes';

/** Fixed, whitelisted ORDER BY clauses: user input never reaches SQL text. */
const ORDER_BY: Record<SortOrder, string> = {
  recent: 'year DESC, month DESC, title ASC',
  oldest: 'year ASC, month ASC, title ASC',
  popular: 'votes DESC, year DESC, month DESC',
};

function parseTags(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

function asCategory(value: string): Category {
  return (CATEGORIES as readonly string[]).includes(value) ? (value as Category) : 'models';
}

function asRegion(value: string): Region {
  return (REGIONS as readonly string[]).includes(value) ? (value as Region) : 'North America';
}

export function rowToEntry(row: EntryRow): Entry {
  return {
    slug: row.slug,
    title: row.title,
    org: row.org,
    category: asCategory(row.category),
    year: row.year,
    month: row.month,
    summary: row.summary,
    body: row.body,
    tags: parseTags(row.tags),
    city: row.city,
    country: row.country,
    region: asRegion(row.region),
    lat: row.lat,
    lng: row.lng,
    featured: row.featured === 1,
    url: row.url,
    votes: row.votes,
  };
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Builds a parameterised WHERE clause mirroring the shared in-memory search. */
export function buildWhere(query: EntryQuery): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (query.category) {
    clauses.push('category = ?');
    params.push(query.category);
  }
  const terms = query.q ? normaliseSearch(query.q).split(/\s+/).filter(Boolean) : [];
  terms.forEach((term) => {
    clauses.push("search_text LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(term)}%`);
  });
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export class D1EntryRepository implements EntryRepository {
  constructor(private readonly db: D1Database) {}

  async list(query: EntryQuery): Promise<EntryPage> {
    const where = buildWhere(query);
    const [rows, count] = await this.db.batch<EntryRow | { total: number }>([
      this.db
        .prepare(`SELECT ${ENTRY_COLUMNS} FROM entries ${where.sql} ORDER BY ${ORDER_BY[query.sort]} LIMIT ? OFFSET ?`)
        .bind(...where.params, query.limit, query.offset),
      this.db.prepare(`SELECT COUNT(*) AS total FROM entries ${where.sql}`).bind(...where.params),
    ]);
    const entries = ((rows?.results ?? []) as EntryRow[]).map(rowToEntry);
    const total = ((count?.results ?? [])[0] as { total: number } | undefined)?.total ?? 0;
    return { entries, total };
  }

  async findBySlug(slug: string): Promise<Entry | null> {
    const row = await this.db
      .prepare(`SELECT ${ENTRY_COLUMNS} FROM entries WHERE slug = ?`)
      .bind(slug)
      .first<EntryRow>();
    return row ? rowToEntry(row) : null;
  }

  /**
   * The curated dataset is small (tens to low hundreds of rows), so stats reuse the
   * shared aggregation instead of duplicating it in SQL. Responses are edge-cached.
   */
  async stats(): Promise<AtlasStats> {
    const { results } = await this.db.prepare(`SELECT ${ENTRY_COLUMNS} FROM entries`).all<EntryRow>();
    return computeStats(results.map(rowToEntry));
  }

  async recordVote(slug: string, voterHash: string, day: string): Promise<VoteResult | null> {
    const [insert, , current] = await this.db.batch<{ votes: number }>([
      this.db
        .prepare('INSERT OR IGNORE INTO votes (entry_id, voter_hash, day) SELECT id, ?, ? FROM entries WHERE slug = ?')
        .bind(voterHash, day, slug),
      this.db
        .prepare('UPDATE entries SET votes = (SELECT COUNT(*) FROM votes WHERE votes.entry_id = entries.id) WHERE slug = ?')
        .bind(slug),
      this.db.prepare('SELECT votes FROM entries WHERE slug = ?').bind(slug),
    ]);
    const row = current?.results?.[0];
    if (!row) return null;
    return { slug, votes: row.votes, accepted: (insert?.meta.changes ?? 0) > 0 };
  }
}
