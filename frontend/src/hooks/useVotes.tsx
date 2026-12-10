import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { castVote } from '../lib/api';

const VOTED_STORAGE_KEY = 'atlas-voted';

export type VoteStatus = 'idle' | 'pending' | 'error';

interface VoteContextValue {
  /** Latest known vote count per slug, overriding stale list data. */
  readonly counts: Readonly<Record<string, number>>;
  readonly voted: ReadonlySet<string>;
  readonly status: Readonly<Record<string, VoteStatus>>;
  readonly message: string | null;
  vote(slug: string, currentVotes: number): Promise<void>;
}

const VoteContext = createContext<VoteContextValue | null>(null);

function loadVoted(): ReadonlySet<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(VOTED_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveVoted(voted: ReadonlySet<string>): void {
  try {
    localStorage.setItem(VOTED_STORAGE_KEY, JSON.stringify([...voted]));
  } catch {
    // Non-critical: the server still de-duplicates votes.
  }
}

export function VoteProvider({ children, onVoted }: { children: ReactNode; onVoted?: () => void }) {
  const [counts, setCounts] = useState<Readonly<Record<string, number>>>({});
  const [voted, setVoted] = useState<ReadonlySet<string>>(loadVoted);
  const [status, setStatus] = useState<Readonly<Record<string, VoteStatus>>>({});
  const [message, setMessage] = useState<string | null>(null);

  const vote = useCallback(
    async (slug: string, currentVotes: number) => {
      if (voted.has(slug)) return;
      setStatus((s) => ({ ...s, [slug]: 'pending' }));
      setCounts((c) => ({ ...c, [slug]: (c[slug] ?? currentVotes) + 1 }));
      setMessage(null);
      try {
        const result = await castVote(slug);
        setCounts((c) => ({ ...c, [slug]: result.votes }));
        setStatus((s) => ({ ...s, [slug]: 'idle' }));
        setVoted((v) => {
          const next = new Set(v).add(slug);
          saveVoted(next);
          return next;
        });
        onVoted?.();
      } catch (error) {
        setCounts((c) => ({ ...c, [slug]: currentVotes }));
        setStatus((s) => ({ ...s, [slug]: 'error' }));
        setMessage(
          error instanceof Error && 'status' in error
            ? error.message
            : 'Voting needs the live API — it is unavailable right now.',
        );
      }
    },
    [voted, onVoted],
  );

  const value = useMemo(() => ({ counts, voted, status, message, vote }), [counts, voted, status, message, vote]);
  return <VoteContext.Provider value={value}>{children}</VoteContext.Provider>;
}

export function useVotes(): VoteContextValue {
  const context = useContext(VoteContext);
  if (!context) throw new Error('useVotes must be used inside <VoteProvider>');
  return context;
}
