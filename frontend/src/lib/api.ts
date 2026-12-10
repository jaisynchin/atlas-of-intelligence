import { SEED_ENTRIES, computeStats, queryEntries } from '@atlas/shared';
import type { ApiEnvelope, AtlasStats, Entry, EntryPage, EntryQuery, VoteResult } from '@atlas/shared';

export type DataSource = 'live' | 'offline';

export interface Sourced<T> {
  readonly data: T;
  readonly source: DataSource;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const REQUEST_TIMEOUT_MS = 6000;

/** Bundled copy of the curated dataset, used when the API is unreachable. */
const OFFLINE_ENTRIES: readonly Entry[] = SEED_ENTRIES.map((e) => ({ ...e, votes: 0 }));

export function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (configured ?? '').replace(/\/$/, '');
}

export function toSearchParams(query: Partial<EntryQuery>): URLSearchParams {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value));
  });
  return params;
}

/** Combines a caller signal with a timeout; avoids AbortSignal.any, which older browsers lack. */
function withTimeout(signal?: AbortSignal): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), REQUEST_TIMEOUT_MS);
  const abort = () => {
    clearTimeout(timer);
    controller.abort(signal?.reason);
  };
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  return controller.signal;
}

async function request<T>(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<T> {
  const combined = withTimeout(signal);
  const response = await fetch(`${apiBaseUrl()}${path}`, { ...init, signal: combined });

  let body: ApiEnvelope<T>;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new ApiError(response.status, 'The server returned an unexpected response.');
  }
  if (!response.ok || !body.success) {
    throw new ApiError(response.status, body.success ? `Request failed (${response.status})` : body.error);
  }
  return body.data;
}

/**
 * Network or server failures fall back to the bundled dataset so the site stays
 * usable; client errors (4xx) and caller aborts are surfaced.
 */
async function withFallback<T>(load: () => Promise<T>, fallback: () => T, signal?: AbortSignal): Promise<Sourced<T>> {
  try {
    return { data: await load(), source: 'live' };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) throw error;
    return { data: fallback(), source: 'offline' };
  }
}

export function fetchEntries(query: EntryQuery, signal?: AbortSignal): Promise<Sourced<EntryPage>> {
  return withFallback(
    () => request<EntryPage>(`/api/entries?${toSearchParams(query)}`, {}, signal),
    () => queryEntries(OFFLINE_ENTRIES, query),
    signal,
  );
}

export function fetchStats(signal?: AbortSignal, fresh = false): Promise<Sourced<AtlasStats>> {
  return withFallback(
    () => request<AtlasStats>('/api/stats', fresh ? { cache: 'no-store' } : {}, signal),
    () => computeStats(OFFLINE_ENTRIES),
    signal,
  );
}

export function fetchEntry(slug: string, signal?: AbortSignal): Promise<Sourced<Entry | null>> {
  return withFallback<Entry | null>(
    () => request<Entry>(`/api/entries/${encodeURIComponent(slug)}`, {}, signal),
    () => OFFLINE_ENTRIES.find((e) => e.slug === slug) ?? null,
    signal,
  ).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return { data: null, source: 'live' as const };
    throw error;
  });
}

export function castVote(slug: string): Promise<VoteResult> {
  return request<VoteResult>(`/api/entries/${encodeURIComponent(slug)}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
}
