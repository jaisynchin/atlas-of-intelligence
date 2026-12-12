import { useMemo } from 'react';
import { Pause, Play } from 'lucide-react';
import { citiesJoinedIn, totalAsOf, visibleCitiesAsOf } from '@atlas/shared';
import type { LocationStat } from '@atlas/shared';
import type { YearBounds } from '../../hooks/useTimeLapse';

interface Props {
  readonly locations: readonly LocationStat[];
  readonly bounds: YearBounds;
  readonly year: number;
  readonly playing: boolean;
  readonly onToggle: () => void;
  readonly onYearChange: (year: number) => void;
}

const MAX_NAMED_CITIES = 3;

/** Milestones recorded in each year of the range, used for the bars behind the slider. */
function yearlyTotals(locations: readonly LocationStat[], { min, max }: YearBounds): number[] {
  const totals = Array.from({ length: max - min + 1 }, () => 0);
  locations.forEach((l) =>
    (l.byYear ?? [{ year: l.firstYear, count: l.count }]).forEach((y) => {
      const slot = y.year - min;
      if (slot >= 0 && slot < totals.length) totals[slot] = (totals[slot] ?? 0) + y.count;
    }),
  );
  return totals;
}

function joinedLabel(joined: readonly LocationStat[]): string {
  const names = joined.slice(0, MAX_NAMED_CITIES).map((l) => l.city);
  const extra = joined.length - names.length;
  return `New on the map: ${names.join(', ')}${extra > 0 ? ` +${extra} more` : ''}`;
}

export function TimeLapseControls({ locations, bounds, year, playing, onToggle, onYearChange }: Props) {
  const totals = useMemo(() => yearlyTotals(locations, bounds), [locations, bounds]);
  const peak = Math.max(1, ...totals);
  const joined = citiesJoinedIn(locations, year);
  const milestones = totalAsOf(locations, year);
  const cities = visibleCitiesAsOf(locations, year);
  const label = playing ? 'Pause' : 'Replay history';

  return (
    <div className="w-full max-w-md rounded-2xl border border-line bg-bg-elevated/80 px-4 py-3 backdrop-blur">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          title={label}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-fg text-bg transition-transform hover:scale-105"
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden className="translate-x-px" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="display text-3xl tabular-nums">{year}</span>
            <span className="truncate text-xs text-fg-muted">
              {`Milestones ${milestones} · Cities ${cities}`}
            </span>
          </div>
          <div className="relative mt-2">
            <div className="pointer-events-none absolute inset-x-1 bottom-3 flex h-6 items-end gap-0.5" aria-hidden>
              {totals.map((total, i) => (
                <span
                  key={bounds.min + i}
                  className={`flex-1 rounded-sm transition-colors ${bounds.min + i <= year ? 'bg-accent/70' : 'bg-line'}`}
                  style={{ height: `${Math.max(8, (total / peak) * 100)}%` }}
                />
              ))}
            </div>
            <input
              type="range"
              min={bounds.min}
              max={bounds.max}
              step={1}
              value={year}
              onChange={(event) => onYearChange(Number(event.target.value))}
              aria-label="Year"
              className="relative block h-8 w-full cursor-pointer accent-accent"
            />
          </div>
          <div className="flex justify-between text-[11px] tabular-nums text-fg-subtle">
            <span>{bounds.min}</span>
            <span>{bounds.max}</span>
          </div>
        </div>
      </div>
      <p className="mt-2 min-h-4 truncate text-xs text-fg-muted">{joined.length > 0 ? joinedLabel(joined) : ' '}</p>
    </div>
  );
}
