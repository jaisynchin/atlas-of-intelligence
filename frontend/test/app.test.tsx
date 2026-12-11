import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SEED_ENTRIES, computeStats, parseEntryQuery, queryEntries } from '@atlas/shared';
import type { Entry } from '@atlas/shared';
import App from '../src/App';
import { useDebouncedValue } from '../src/hooks/useDebouncedValue';
import { renderHook } from '@testing-library/react';

// WebGL is unavailable in jsdom; the globe is exercised manually in the browser.
vi.mock('../src/components/globe/GlobeCanvas', () => ({
  default: ({ onSelect, locations }: { onSelect: (l: unknown) => void; locations: { city: string }[] }) => (
    <button type="button" onClick={() => onSelect(locations[0])}>
      Globe stub: {locations[0]?.city}
    </button>
  ),
}));

const entries: Entry[] = SEED_ENTRIES.map((e, i) => ({ ...e, votes: i === 3 ? 5 : 0 }));
/** Expected counts are derived from the dataset so adding milestones never breaks these tests. */
const POLICY_COUNT = SEED_ENTRIES.filter((e) => e.category === 'policy').length;
const ALPHAFOLD_COUNT = SEED_ENTRIES.filter((e) =>
  [e.title, e.org, e.summary, e.city, e.country, ...e.tags].join(' ').toLowerCase().includes('alphafold'),
).length;

function envelope(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, data: status < 400 ? data : null, error: status < 400 ? null : data }), {
    status,
  });
}

/** Minimal in-memory API mirroring the Worker's routes. */
function fakeApi(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(String(input), 'http://localhost');
  if (url.pathname === '/api/stats') return Promise.resolve(envelope(computeStats(entries)));
  if (url.pathname === '/api/entries') {
    const parsed = parseEntryQuery(Object.fromEntries(url.searchParams));
    return Promise.resolve(parsed.ok ? envelope(queryEntries(entries, parsed.query)) : envelope(parsed.error, 400));
  }
  const slug = /^\/api\/entries\/([^/]+)$/.exec(url.pathname)?.[1];
  const entry = entries.find((e) => e.slug === slug);
  return Promise.resolve(entry ? envelope(entry) : envelope('Entry not found', 404));
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  document.documentElement.classList.remove('dark');
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('App', () => {
  it('loads live data into the hero, charts and archive', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeApi);
    render(<App />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/taught machines to think/i);
    expect(await screen.findByText(new RegExp(`${SEED_ENTRIES.length} milestones`))).toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBeGreaterThan(30);
    expect(screen.getByText('Milestones per year')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /share of milestones by region/i })).toBeInTheDocument();
    expect(screen.getAllByText('Live')[0]).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /globe stub/i })).toBeInTheDocument();

    const leaderboard = screen.getByText('Community favourites').closest('article')!;
    expect(within(leaderboard).getByText(entries[3]!.title)).toBeInTheDocument();
  });

  it('filters the archive by search, chart category and globe city, and syncs the URL', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeApi);
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(new RegExp(`${SEED_ENTRIES.length} milestones`));

    await user.type(screen.getByRole('searchbox'), 'alphafold');
    expect(await screen.findByText(new RegExp(`${ALPHAFOLD_COUNT} milestone`))).toBeInTheDocument();
    expect(window.location.search).toContain('q=alphafold');

    await user.clear(screen.getByRole('searchbox'));
    await user.click(screen.getByRole('button', { name: /^policy: \d+ milestones/i }));
    await waitFor(() => expect(window.location.search).toContain('category=policy'));
    expect(await screen.findByText(new RegExp(`${POLICY_COUNT} milestone`))).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: /globe stub/i }));
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue('San Francisco'));
    await waitFor(() => expect(window.location.search).not.toContain('category'));
  });

  it('opens a deep-linked entry and closes it with Escape', async () => {
    window.history.replaceState(null, '', '/?entry=eu-ai-act');
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeApi);
    render(<App />);

    const dialog = await screen.findByRole('dialog', { name: 'EU AI Act' });
    expect(dialog).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(window.location.search).not.toContain('entry=');
  });

  it('opens entries from the leaderboard even when filtered out of the grid', async () => {
    window.history.replaceState(null, '', '/?category=policy');
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeApi);
    render(<App />);
    const leaderboard = (await screen.findByText('Community favourites')).closest('article')!;
    await userEvent.click(await within(leaderboard).findByRole('button', { name: new RegExp(entries[3]!.title) }));
    expect(await screen.findByRole('dialog', { name: entries[3]!.title })).toBeInTheDocument();
  });

  it('toggles and persists the theme', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeApi);
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('atlas-theme')).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: /switch to light theme/i }));
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('falls back to the bundled dataset when the API is down', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    render(<App />);
    expect(await screen.findByText(new RegExp(`${SEED_ENTRIES.length} milestones`))).toBeInTheDocument();
    expect(screen.getAllByText('Offline copy')[0]).toBeInTheDocument();
    expect(screen.getByText(/no votes yet/i)).toBeInTheDocument();
  });

  it('shows validation errors from the API', async () => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) =>
      String(input).startsWith('/api/entries') ? Promise.resolve(envelope('q: too long', 400)) : fakeApi(input),
    );
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('q: too long');
  });
});

describe('useDebouncedValue', () => {
  it('only emits the latest value after the delay', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 200), { initialProps: { v: 'a' } });
    rerender({ v: 'ab' });
    rerender({ v: 'abc' });
    expect(result.current).toBe('a');
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe('abc');
    vi.useRealTimers();
  });
});
