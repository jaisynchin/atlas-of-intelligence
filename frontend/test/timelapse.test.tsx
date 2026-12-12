import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SEED_ENTRIES, computeLocations } from '@atlas/shared';
import { TICK_MS, useTimeLapse } from '../src/hooks/useTimeLapse';
import { TimeLapseControls } from '../src/components/globe/TimeLapseControls';

const locations = computeLocations(SEED_ENTRIES.map((e) => ({ ...e, votes: 0 })));
const bounds = { min: 2017, max: 2026 };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useTimeLapse', () => {
  it('rests on the latest year, not playing', () => {
    const { result } = renderHook(() => useTimeLapse(bounds));
    expect(result.current.year).toBe(2026);
    expect(result.current.playing).toBe(false);
  });

  it('has no year when there is nothing to plot', () => {
    const { result } = renderHook(() => useTimeLapse(null));
    expect(result.current.year).toBeNull();
  });

  it('restarts from the first year when played from the end, then advances one year per tick', () => {
    const { result } = renderHook(() => useTimeLapse(bounds));
    act(() => result.current.toggle());
    expect(result.current.playing).toBe(true);
    expect(result.current.year).toBe(2017);

    act(() => void vi.advanceTimersByTime(TICK_MS));
    expect(result.current.year).toBe(2018);
    act(() => void vi.advanceTimersByTime(TICK_MS * 2));
    expect(result.current.year).toBe(2020);
  });

  it('stops and returns to the latest year when it reaches the end', () => {
    const { result } = renderHook(() => useTimeLapse(bounds));
    act(() => result.current.toggle());
    act(() => void vi.advanceTimersByTime(TICK_MS * 20));
    expect(result.current.playing).toBe(false);
    expect(result.current.year).toBe(2026);
  });

  it('pauses on the current year', () => {
    const { result } = renderHook(() => useTimeLapse(bounds));
    act(() => result.current.toggle());
    act(() => void vi.advanceTimersByTime(TICK_MS * 3));
    act(() => result.current.toggle());
    expect(result.current.playing).toBe(false);
    expect(result.current.year).toBe(2020);
    act(() => void vi.advanceTimersByTime(TICK_MS * 5));
    expect(result.current.year).toBe(2020);
  });

  it('scrubbing pauses playback and clamps to the bounds', () => {
    const { result } = renderHook(() => useTimeLapse(bounds));
    act(() => result.current.toggle());
    act(() => result.current.setYear(2022));
    expect(result.current.playing).toBe(false);
    expect(result.current.year).toBe(2022);
    act(() => result.current.setYear(1999));
    expect(result.current.year).toBe(2017);
    act(() => result.current.setYear(3000));
    expect(result.current.year).toBe(2026);
  });

  it('follows a growing latest year while resting at the end', () => {
    const { result, rerender } = renderHook(({ b }) => useTimeLapse(b), { initialProps: { b: bounds } });
    rerender({ b: { min: 2017, max: 2027 } });
    expect(result.current.year).toBe(2027);
  });
});

describe('TimeLapseControls', () => {
  const baseProps = { locations, bounds, year: 2021, playing: false, onToggle: vi.fn(), onYearChange: vi.fn() };

  it('shows the year with cumulative milestone and city counts', () => {
    render(<TimeLapseControls {...baseProps} />);
    const expected = SEED_ENTRIES.filter((e) => e.year <= 2021);
    expect(screen.getByText('2021')).toBeInTheDocument();
    const cities = new Set(expected.map((e) => e.city)).size;
    expect(screen.getByText(`Milestones ${expected.length} · Cities ${cities}`)).toBeInTheDocument();
  });

  it('labels the toggle by state and calls back', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const { rerender } = render(<TimeLapseControls {...baseProps} onToggle={onToggle} />);
    await user.click(screen.getByRole('button', { name: /replay history/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<TimeLapseControls {...baseProps} onToggle={onToggle} playing />);
    expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();
  });

  it('exposes an accessible year slider', () => {
    render(<TimeLapseControls {...baseProps} />);
    const slider = screen.getByRole('slider', { name: /year/i });
    expect(slider).toHaveAttribute('min', '2017');
    expect(slider).toHaveAttribute('max', '2026');
    expect(slider).toHaveValue('2021');
  });

  it('names the cities that join the map in the current year', () => {
    const joined = locations.find((l) => l.firstYear === 2017)!;
    render(<TimeLapseControls {...baseProps} year={2017} />);
    expect(screen.getByText(new RegExp(`New on the map.*${joined.city}`))).toBeInTheDocument();
  });
});
