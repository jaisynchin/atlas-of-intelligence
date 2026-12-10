import { CATEGORIES, SORT_ORDERS } from '@atlas/shared';
import type { Category, SortOrder } from '@atlas/shared';

export interface ExplorerFilters {
  readonly category: Category | undefined;
  readonly q: string;
  readonly sort: SortOrder;
}

export const DEFAULT_FILTERS: ExplorerFilters = { category: undefined, q: '', sort: 'recent' };

export function readFilters(search: string): ExplorerFilters {
  const params = new URLSearchParams(search);
  const category = params.get('category');
  const sort = params.get('sort');
  return {
    category: (CATEGORIES as readonly string[]).includes(category ?? '') ? (category as Category) : undefined,
    q: (params.get('q') ?? '').slice(0, 80),
    sort: (SORT_ORDERS as readonly string[]).includes(sort ?? '') ? (sort as SortOrder) : 'recent',
  };
}

export function writeFilters(filters: ExplorerFilters, current: string): string {
  const params = new URLSearchParams(current);
  const set = (key: string, value: string | undefined, fallback?: string) =>
    value && value !== fallback ? params.set(key, value) : params.delete(key);
  set('category', filters.category);
  set('q', filters.q.trim());
  set('sort', filters.sort, 'recent');
  const query = params.toString();
  return query ? `?${query}` : '';
}
