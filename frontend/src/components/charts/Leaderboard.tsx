import { motion } from 'motion/react';
import { Heart } from 'lucide-react';
import type { VoteLeader } from '@atlas/shared';

interface Props {
  readonly leaders: readonly VoteLeader[];
  readonly onOpen: (slug: string) => void;
}

export function Leaderboard({ leaders, onOpen }: Props) {
  if (leaders.length === 0) {
    return (
      <p className="text-sm leading-relaxed text-fg-muted">
        No votes yet. Open any milestone in the archive and tap <Heart size={13} className="inline" aria-label="vote" /> to
        start the community ranking.
      </p>
    );
  }
  const max = leaders[0]!.votes;
  return (
    <ol className="grid gap-1">
      {leaders.map((leader, i) => (
        <li key={leader.slug}>
          <button
            type="button"
            onClick={() => onOpen(leader.slug)}
            className="group relative grid w-full grid-cols-[1.5rem_1fr_auto] items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-card-hover"
          >
            <motion.span
              aria-hidden
              className="absolute inset-y-1 left-0 rounded-xl bg-accent/10"
              initial={{ width: 0 }}
              animate={{ width: `${(leader.votes / max) * 100}%` }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            />
            <span className="relative font-mono text-xs text-fg-subtle">{String(i + 1).padStart(2, '0')}</span>
            <span className="relative min-w-0">
              <span className="block truncate text-sm font-medium group-hover:underline">{leader.title}</span>
              <span className="block truncate text-xs text-fg-muted">{leader.org}</span>
            </span>
            <span className="relative inline-flex items-center gap-1 font-mono text-sm tabular-nums">
              <Heart size={12} className="fill-accent text-accent" aria-hidden />
              {leader.votes}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
