import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { SEED_ENTRIES } from '@atlas/shared';
import type { Entry } from '@atlas/shared';
import { FilterBar } from '../src/components/explorer/FilterBar';
import { Explorer } from '../src/components/explorer/Explorer';
import { EntryDetail } from '../src/components/explorer/EntryDetail';
import { CategoryBars } from '../src/components/charts/CategoryBars';
import { VoteProvider } from '../src/hooks/useVotes';
import { DEFAULT_FILTERS } from '../src/lib/urlState';
import type { ExplorerFilters } from '../src/lib/urlState';

const entries: Entry[] = SEED_ENTRIES.slice(0, 6).map((e) => ({ ...e, votes: 2 }));

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function ControlledFilterBar({ onChange }: { onChange: (f: ExplorerFilters) => void }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  return (
    <FilterBar
      filters={filters}
      onChange={(next) => {
        setFilters(next);
        onChange(next);
      }}
    />
  );
}

describe('FilterBar', () => {
  it('updates search, category and sort', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledFilterBar onChange={onChange} />);

    await user.type(screen.getByRole('searchbox', { name: /search milestones/i }), 'gpt');
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_FILTERS, q: 'gpt' });

    await user.click(screen.getByRole('button', { name: 'Policy' }));
    expect(onChange).toHaveBeenLastCalledWith({ category: 'policy', q: 'gpt', sort: 'recent' });
    expect(screen.getByRole('button', { name: 'Policy' })).toHaveAttribute('aria-pressed', 'true');

    await user.selectOptions(screen.getByRole('combobox', { name: /sort/i }), 'popular');
    expect(onChange).toHaveBeenLastCalledWith({ category: 'policy', q: 'gpt', sort: 'popular' });

    await user.click(screen.getByRole('button', { name: /clear search/i }));
    expect(onChange).toHaveBeenLastCalledWith({ category: 'policy', q: '', sort: 'popular' });
  });
});

describe('Explorer', () => {
  const base = { source: 'live' as const, loading: false, error: null };

  it('renders a card per entry and opens details', async () => {
    const onOpen = vi.fn();
    render(
      <VoteProvider>
        <Explorer filters={DEFAULT_FILTERS} onFiltersChange={vi.fn()} result={{ ...base, data: { entries, total: 6 } }} onOpen={onOpen} />
      </VoteProvider>,
    );
    expect(screen.getAllByRole('article')).toHaveLength(6);
    expect(screen.getByText(/6 milestones/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: entries[0]!.title }));
    expect(onOpen).toHaveBeenCalledWith(entries[0], expect.any(HTMLElement));
  });

  it('shows an empty state that clears filters', async () => {
    const onFiltersChange = vi.fn();
    render(
      <VoteProvider>
        <Explorer
          filters={{ category: 'policy', q: 'zzz', sort: 'popular' }}
          onFiltersChange={onFiltersChange}
          result={{ ...base, data: { entries: [], total: 0 } }}
          onOpen={vi.fn()}
        />
      </VoteProvider>,
    );
    expect(screen.getByText(/nothing on the map/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onFiltersChange).toHaveBeenCalledWith({ category: undefined, q: '', sort: 'popular' });
  });

  it('shows a loading skeleton before data arrives', () => {
    render(
      <VoteProvider>
        <Explorer filters={DEFAULT_FILTERS} onFiltersChange={vi.fn()} result={{ ...base, loading: true, data: null }} onOpen={vi.fn()} />
      </VoteProvider>,
    );
    expect(screen.getByLabelText(/loading milestones/i)).toHaveAttribute('aria-busy', 'true');
  });
});

describe('EntryDetail and voting', () => {
  const entry = entries[0]!;

  it('casts a vote, updates the count and remembers it', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { slug: entry.slug, votes: 9, accepted: true }, error: null }), { status: 201 }),
    );
    const onVoted = vi.fn();
    render(
      <VoteProvider onVoted={onVoted}>
        <EntryDetail entry={entry} related={[]} onClose={vi.fn()} onOpenRelated={vi.fn()} />
      </VoteProvider>,
    );
    expect(screen.getByRole('dialog', { name: entry.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^vote for/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /you voted/i })).toBeDisabled());
    expect(screen.getByRole('button', { name: /you voted/i })).toHaveTextContent('9');
    expect(onVoted).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('atlas-voted') ?? '[]')).toContain(entry.slug);
  });

  it('rolls back and explains when voting fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    render(
      <VoteProvider>
        <EntryDetail entry={entry} related={[]} onClose={vi.fn()} onOpenRelated={vi.fn()} />
      </VoteProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: /^vote for/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/unavailable/i);
    expect(screen.getByRole('button', { name: /^vote for/i })).toHaveTextContent('2');
  });

  it('closes on Escape and opens related entries', async () => {
    const onClose = vi.fn();
    const onOpenRelated = vi.fn();
    const related = entries.slice(1, 3);
    render(
      <VoteProvider>
        <EntryDetail entry={entry} related={related} onClose={onClose} onOpenRelated={onOpenRelated} />
      </VoteProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: new RegExp(related[0]!.title) }));
    expect(onOpenRelated).toHaveBeenCalledWith(related[0]);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('CategoryBars', () => {
  it('toggles a category filter', async () => {
    const onSelect = vi.fn();
    const data = [
      { category: 'models' as const, count: 5 },
      { category: 'policy' as const, count: 2 },
    ];
    const { rerender } = render(<CategoryBars data={data} active={undefined} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /policy: 2 milestones/i }));
    expect(onSelect).toHaveBeenCalledWith('policy');

    rerender(<CategoryBars data={data} active="policy" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /policy: 2 milestones\. clear filter/i }));
    expect(onSelect).toHaveBeenLastCalledWith(undefined);
  });
});
