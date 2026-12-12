import { useCallback, useEffect, useState } from 'react';

export interface YearBounds {
  readonly min: number;
  readonly max: number;
}

export interface TimeLapse {
  /** The year the globe shows. Null when there is nothing to plot. */
  readonly year: number | null;
  readonly playing: boolean;
  /** Plays from the start (or from the end), or pauses. */
  toggle(): void;
  /** Jumps to a year and pauses. */
  setYear(year: number): void;
}

/** Milliseconds each year is shown during playback. */
export const TICK_MS = 900;

interface State {
  /** Requested year, or null to rest on the latest year (and follow it as new milestones arrive). */
  readonly requested: number | null;
  readonly playing: boolean;
}

const RESTING: State = { requested: null, playing: false };

const clamp = (value: number, { min, max }: YearBounds): number => Math.max(min, Math.min(max, value));

export function useTimeLapse(bounds: YearBounds | null): TimeLapse {
  const [state, setState] = useState<State>(RESTING);
  const min = bounds?.min;
  const max = bounds?.max;
  const year = bounds ? clamp(state.requested ?? bounds.max, bounds) : null;

  useEffect(() => {
    if (!state.playing || min === undefined || max === undefined) return undefined;
    const timer = window.setInterval(() => {
      setState((current) => {
        const next = clamp((current.requested ?? max) + 1, { min, max });
        return next >= max ? RESTING : { requested: next, playing: true };
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [state.playing, min, max]);

  const toggle = useCallback(() => {
    if (min === undefined || max === undefined) return;
    setState((current) => {
      if (current.playing) return { ...current, playing: false };
      const atEnd = current.requested === null || current.requested >= max;
      return { requested: atEnd ? min : current.requested, playing: true };
    });
  }, [min, max]);

  const setYear = useCallback(
    (value: number) => {
      if (min === undefined || max === undefined) return;
      const next = clamp(value, { min, max });
      setState({ requested: next >= max ? null : next, playing: false });
    },
    [min, max],
  );

  return { year, playing: state.playing, toggle, setYear };
}
