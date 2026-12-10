import { computeStats, queryEntries } from '@atlas/shared';
import type { AtlasStats, Entry, EntryPage, EntryQuery, VoteResult } from '@atlas/shared';
import type { EntryRepository } from './repository';

/** In-memory repository used by tests. Never mutates the entries it was given. */
export class MemoryEntryRepository implements EntryRepository {
  private entries: readonly Entry[];
  private readonly ballots = new Set<string>();

  constructor(entries: readonly Entry[]) {
    this.entries = entries;
  }

  async list(query: EntryQuery): Promise<EntryPage> {
    return queryEntries(this.entries, query);
  }

  async findBySlug(slug: string): Promise<Entry | null> {
    return this.entries.find((e) => e.slug === slug) ?? null;
  }

  async stats(): Promise<AtlasStats> {
    return computeStats(this.entries);
  }

  async recordVote(slug: string, voterHash: string, day: string): Promise<VoteResult | null> {
    const existing = this.entries.find((e) => e.slug === slug);
    if (!existing) return null;
    const ballot = `${slug}|${voterHash}|${day}`;
    if (this.ballots.has(ballot)) return { slug, votes: existing.votes, accepted: false };
    this.ballots.add(ballot);
    const updated = { ...existing, votes: existing.votes + 1 };
    this.entries = this.entries.map((e) => (e.slug === slug ? updated : e));
    return { slug, votes: updated.votes, accepted: true };
  }
}
