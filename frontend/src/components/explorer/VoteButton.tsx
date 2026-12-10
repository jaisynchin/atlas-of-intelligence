import { motion } from 'motion/react';
import { Heart, LoaderCircle } from 'lucide-react';
import type { Entry } from '@atlas/shared';
import { useVotes } from '../../hooks/useVotes';

export function useEntryVotes(entry: Entry): number {
  const { counts } = useVotes();
  return counts[entry.slug] ?? entry.votes;
}

export function VoteButton({ entry, size = 'md' }: { entry: Entry; size?: 'sm' | 'md' }) {
  const { voted, status, vote } = useVotes();
  const votes = useEntryVotes(entry);
  const hasVoted = voted.has(entry.slug);
  const pending = status[entry.slug] === 'pending';
  const small = size === 'sm';

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      disabled={hasVoted || pending}
      onClick={(event) => {
        event.stopPropagation();
        void vote(entry.slug, votes);
      }}
      aria-pressed={hasVoted}
      aria-label={hasVoted ? `You voted for ${entry.title}. ${votes} votes` : `Vote for ${entry.title}. ${votes} votes`}
      className={`inline-flex items-center gap-2 rounded-full border font-mono tabular-nums transition-colors disabled:cursor-default ${
        small ? 'h-8 px-3 text-xs' : 'h-11 px-5 text-sm'
      } ${
        hasVoted
          ? 'border-accent/40 bg-accent/10 text-accent'
          : 'border-line text-fg-muted hover:border-accent hover:text-accent'
      }`}
    >
      {pending ? (
        <LoaderCircle size={small ? 13 : 16} className="animate-spin" aria-hidden />
      ) : (
        <motion.span
          key={String(hasVoted)}
          initial={hasVoted ? { scale: 0.4 } : false}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 15 }}
          className="inline-flex"
        >
          <Heart size={small ? 13 : 16} className={hasVoted ? 'fill-current' : ''} aria-hidden />
        </motion.span>
      )}
      {votes}
      {!small && <span className="font-sans">{hasVoted ? 'Voted' : 'Vote'}</span>}
    </motion.button>
  );
}
