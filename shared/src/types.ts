export const CATEGORIES = [
  'models',
  'research',
  'open-source',
  'creative',
  'agents',
  'infrastructure',
  'policy',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const REGIONS = ['North America', 'Europe', 'Asia', 'Middle East'] as const;

export type Region = (typeof REGIONS)[number];

export const SORT_ORDERS = ['recent', 'oldest', 'popular'] as const;

export type SortOrder = (typeof SORT_ORDERS)[number];

export interface CategoryMeta {
  readonly id: Category;
  readonly label: string;
  readonly description: string;
  /** CSS colour used for chips, chart bars and globe markers. */
  readonly color: string;
}

export interface SeedEntry {
  readonly slug: string;
  readonly title: string;
  readonly org: string;
  readonly category: Category;
  readonly year: number;
  readonly month: number;
  readonly summary: string;
  readonly body: string;
  readonly tags: readonly string[];
  readonly city: string;
  readonly country: string;
  readonly region: Region;
  readonly lat: number;
  readonly lng: number;
  readonly featured: boolean;
  readonly url: string;
}

export interface Entry extends SeedEntry {
  readonly votes: number;
}

export interface EntryQuery {
  readonly category?: Category;
  readonly q?: string;
  readonly sort: SortOrder;
  readonly limit: number;
  readonly offset: number;
}

export interface EntryPage {
  readonly entries: readonly Entry[];
  readonly total: number;
}

export interface CategoryCount {
  readonly category: Category;
  readonly count: number;
}

export interface YearCount {
  readonly year: number;
  readonly count: number;
}

export interface RegionCount {
  readonly region: Region;
  readonly count: number;
}

export interface LocationStat {
  readonly city: string;
  readonly country: string;
  readonly lat: number;
  readonly lng: number;
  readonly count: number;
  /** Year of the earliest milestone recorded in this city. */
  readonly firstYear: number;
  /** Milestones per year in this city (only years that have any), ascending. Drives the time-lapse. */
  readonly byYear: readonly YearCount[];
  readonly orgs: readonly string[];
  readonly dominantCategory: Category;
}

export interface VoteLeader {
  readonly slug: string;
  readonly title: string;
  readonly org: string;
  readonly votes: number;
}

export interface AtlasStats {
  readonly total: number;
  readonly organisations: number;
  readonly totalVotes: number;
  readonly byCategory: readonly CategoryCount[];
  readonly byYear: readonly YearCount[];
  readonly byRegion: readonly RegionCount[];
  readonly locations: readonly LocationStat[];
  readonly topVoted: readonly VoteLeader[];
}

export interface VoteResult {
  readonly slug: string;
  readonly votes: number;
  /** false when this visitor already voted for the entry today. */
  readonly accepted: boolean;
}

export interface ApiSuccess<T> {
  readonly success: true;
  readonly data: T;
  readonly error: null;
}

export interface ApiFailure {
  readonly success: false;
  readonly data: null;
  readonly error: string;
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;
