import type { AtlasStats, Entry, EntryPage, EntryQuery, VoteResult } from '@atlas/shared';

/**
 * Storage boundary for the API. The router depends only on this interface,
 * so the D1 implementation can be swapped for an in-memory one in tests.
 */
export interface EntryRepository {
  list(query: EntryQuery): Promise<EntryPage>;
  findBySlug(slug: string): Promise<Entry | null>;
  stats(): Promise<AtlasStats>;
  /**
   * Records one vote per voter per entry per UTC day (`day` is `YYYY-MM-DD`).
   * Returns null when the entry does not exist.
   */
  recordVote(slug: string, voterHash: string, day: string): Promise<VoteResult | null>;
}
