import { useCallback, useEffect, useState } from 'react';
import type { AtlasStats, EntryPage, EntryQuery } from '@atlas/shared';
import { fetchEntries, fetchStats } from '../lib/api';
import type { DataSource } from '../lib/api';

export interface AsyncState<T> {
  readonly data: T | null;
  readonly source: DataSource | null;
  readonly loading: boolean;
  readonly error: string | null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export function useStats(): AsyncState<AtlasStats> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<AtlasStats>>({ data: null, source: null, loading: true, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    fetchStats(controller.signal, version > 0)
      .then(({ data, source }) => setState({ data, source, loading: false, error: null }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error: errorMessage(error) }));
      });
    return () => controller.abort();
  }, [version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}

export function useEntries(query: EntryQuery): AsyncState<EntryPage> {
  const [state, setState] = useState<AsyncState<EntryPage>>({ data: null, source: null, loading: true, error: null });
  const { category, q, sort, limit, offset } = query;

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchEntries({ category, q, sort, limit, offset }, controller.signal)
      .then(({ data, source }) => setState({ data, source, loading: false, error: null }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error: errorMessage(error) }));
      });
    return () => controller.abort();
  }, [category, q, sort, limit, offset]);

  return state;
}
