import { CloudOff, Radio } from 'lucide-react';
import type { DataSource } from '../../lib/api';

export function SourceBadge({ source }: { source: DataSource | null }) {
  if (!source) return null;
  const live = source === 'live';
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-fg-muted"
      title={live ? 'Data served by the Atlas API' : 'API unreachable: showing the bundled dataset. Voting is unavailable.'}
    >
      {live ? <Radio size={12} className="text-emerald-500" /> : <CloudOff size={12} className="text-amber-500" />}
      {live ? 'Live' : 'Offline copy'}
    </span>
  );
}
