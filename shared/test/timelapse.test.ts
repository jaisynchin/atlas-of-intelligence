import { describe, expect, it } from 'vitest';
import {
  SEED_ENTRIES,
  citiesJoinedIn,
  computeLocations,
  countAsOf,
  totalAsOf,
  visibleCitiesAsOf,
  yearBounds,
} from '../src';
import type { Entry, LocationStat } from '../src';

const entries: Entry[] = SEED_ENTRIES.map((e) => ({ ...e, votes: 0 }));
const locations = computeLocations(entries);

function location(overrides: Partial<LocationStat>): LocationStat {
  return {
    city: 'Testville',
    country: 'Testland',
    lat: 0,
    lng: 0,
    count: 3,
    firstYear: 2020,
    byYear: [
      { year: 2020, count: 1 },
      { year: 2022, count: 2 },
    ],
    orgs: ['Org'],
    dominantCategory: 'models',
    ...overrides,
  };
}

describe('computeLocations byYear', () => {
  it('lists each year with milestones in ascending order', () => {
    locations.forEach((l) => {
      const years = l.byYear.map((y) => y.year);
      expect(years).toEqual([...years].sort((a, b) => a - b));
      expect(new Set(years).size).toBe(years.length);
    });
  });

  it('sums to the city total and starts at firstYear', () => {
    locations.forEach((l) => {
      expect(l.byYear.reduce((sum, y) => sum + y.count, 0)).toBe(l.count);
      expect(l.byYear[0]!.year).toBe(l.firstYear);
    });
  });
});

describe('countAsOf', () => {
  const place = location({});

  it('is zero before the first milestone', () => {
    expect(countAsOf(place, 2019)).toBe(0);
  });

  it('accumulates milestones up to and including the year', () => {
    expect(countAsOf(place, 2020)).toBe(1);
    expect(countAsOf(place, 2021)).toBe(1);
    expect(countAsOf(place, 2022)).toBe(3);
    expect(countAsOf(place, 2100)).toBe(3);
  });

  it('falls back to the full count from firstYear when byYear is missing (older API)', () => {
    const legacy = { ...place, byYear: undefined } as unknown as LocationStat;
    expect(countAsOf(legacy, 2019)).toBe(0);
    expect(countAsOf(legacy, 2020)).toBe(3);
  });
});

describe('yearBounds', () => {
  it('spans the earliest to the latest milestone year', () => {
    const bounds = yearBounds(locations);
    expect(bounds?.min).toBe(Math.min(...entries.map((e) => e.year)));
    expect(bounds?.max).toBe(Math.max(...entries.map((e) => e.year)));
  });

  it('returns null for an empty atlas', () => {
    expect(yearBounds([])).toBeNull();
  });
});

describe('totalAsOf and visibleCitiesAsOf', () => {
  it('match a direct count over the entries', () => {
    [2017, 2020, 2023, 2100].forEach((year) => {
      expect(totalAsOf(locations, year)).toBe(entries.filter((e) => e.year <= year).length);
      expect(visibleCitiesAsOf(locations, year)).toBe(
        new Set(entries.filter((e) => e.year <= year).map((e) => e.city)).size,
      );
    });
  });
});

describe('citiesJoinedIn', () => {
  it('returns only cities whose first milestone is in that year, busiest first', () => {
    const a = location({ city: 'A', firstYear: 2021, count: 1, byYear: [{ year: 2021, count: 1 }] });
    const b = location({ city: 'B', firstYear: 2021, count: 5, byYear: [{ year: 2021, count: 5 }] });
    const c = location({ city: 'C', firstYear: 2022, count: 1, byYear: [{ year: 2022, count: 1 }] });
    expect(citiesJoinedIn([a, b, c], 2021).map((l) => l.city)).toEqual(['B', 'A']);
    expect(citiesJoinedIn([a, b, c], 2020)).toEqual([]);
  });
});
