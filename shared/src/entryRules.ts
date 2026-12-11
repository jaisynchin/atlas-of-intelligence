import { slugSchema } from './query';
import { CATEGORIES, REGIONS } from './types';
import type { SeedEntry } from './types';

/** Most milestones the weekly agent may add in a single run. */
export const MAX_NEW_ENTRIES = 3;

export interface RuleContext {
  readonly now: Date;
  readonly allowedHosts: readonly string[];
}

export interface BatchResult {
  readonly added: readonly SeedEntry[];
  readonly errors: readonly string[];
}

/** True when `url` is https and its host is, or is a subdomain of, an allowed domain. */
export function isAllowedSource(url: string, allowedHosts: readonly string[]): boolean {
  // `shared` has no DOM/Node types, so the host is read with a strict pattern. It rejects
  // credentials ("user@host") and anything that is not plain https.
  const match = /^https:\/\/([a-z0-9.-]+)(?::\d+)?(?:[/?#]|$)/i.exec(url.trim());
  const host = match?.[1]?.toLowerCase();
  if (!host) return false;
  return allowedHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

function lengthProblem(label: string, value: string, min: number, max: number): string[] {
  const length = value.trim().length;
  return length < min || length > max ? [`${label} must be ${min}-${max} characters (got ${length})`] : [];
}

function dateProblems(entry: SeedEntry, now: Date): string[] {
  if (!Number.isInteger(entry.year) || entry.year < 1950) return ['year must be an integer from 1950'];
  if (!Number.isInteger(entry.month) || entry.month < 1 || entry.month > 12) return ['month must be 1-12'];
  const entryIndex = entry.year * 12 + entry.month;
  const nowIndex = now.getUTCFullYear() * 12 + (now.getUTCMonth() + 1);
  return entryIndex > nowIndex ? ['date is in the future'] : [];
}

function placeProblems(entry: SeedEntry): string[] {
  const problems: string[] = [];
  if (!REGIONS.includes(entry.region)) problems.push(`region must be one of ${REGIONS.join(', ')}`);
  if (!(entry.lat >= -90 && entry.lat <= 90)) problems.push('lat must be between -90 and 90');
  if (!(entry.lng >= -180 && entry.lng <= 180)) problems.push('lng must be between -180 and 180');
  if (!entry.city.trim() || !entry.country.trim()) problems.push('city and country are required');
  return problems;
}

function tagProblems(tags: readonly string[]): string[] {
  if (tags.length < 1 || tags.length > 6) return ['tags must contain 1-6 items'];
  const bad = tags.some((tag) => tag.length < 1 || tag.length > 30 || tag !== tag.toLowerCase());
  return bad ? ['tags must be 1-30 characters and lower-case'] : [];
}

/** Returns a list of problems with one new entry; empty means it passes. */
export function validateEntry(entry: SeedEntry, context: RuleContext): string[] {
  const problems: string[] = [];
  if (!slugSchema.safeParse(entry.slug).success) problems.push('slug must be kebab-case');
  problems.push(...lengthProblem('title', entry.title, 3, 120));
  problems.push(...lengthProblem('org', entry.org, 2, 80));
  problems.push(...lengthProblem('summary', entry.summary, 20, 200));
  problems.push(...lengthProblem('body', entry.body, 80, 700));
  if (!CATEGORIES.includes(entry.category)) problems.push(`category must be one of ${CATEGORIES.join(', ')}`);
  problems.push(...dateProblems(entry, context.now));
  problems.push(...placeProblems(entry));
  problems.push(...tagProblems(entry.tags));
  if (entry.featured) problems.push('new entries must not be featured');
  if (!isAllowedSource(entry.url, context.allowedHosts)) problems.push('url must be https on an allowed source domain');
  return problems.map((problem) => `${entry.slug || '(no slug)'}: ${problem}`);
}

function baselineProblems(base: readonly SeedEntry[], next: readonly SeedEntry[]): string[] {
  const nextBySlug = new Map(next.map((entry) => [entry.slug, entry]));
  const problems: string[] = [];
  for (const original of base) {
    const current = nextBySlug.get(original.slug);
    if (!current) problems.push(`${original.slug}: existing entry was removed`);
    else if (JSON.stringify(current) !== JSON.stringify(original)) problems.push(`${original.slug}: existing entry was modified`);
  }
  return problems;
}

function duplicateProblems(base: readonly SeedEntry[], added: readonly SeedEntry[]): string[] {
  const urls = new Set(base.map((entry) => entry.url));
  const slugs = new Set<string>();
  const problems: string[] = [];
  for (const entry of added) {
    if (slugs.has(entry.slug)) problems.push(`${entry.slug}: duplicate slug`);
    if (urls.has(entry.url)) problems.push(`${entry.slug}: duplicate url`);
    slugs.add(entry.slug);
    urls.add(entry.url);
  }
  return problems;
}

/**
 * Compares the committed dataset with a proposed one. Only additions are allowed:
 * existing entries must be unchanged, and each new entry must pass every rule.
 */
export function validateBatch(base: readonly SeedEntry[], next: readonly SeedEntry[], context: RuleContext): BatchResult {
  const baseSlugs = new Set(base.map((entry) => entry.slug));
  const added = next.filter((entry) => !baseSlugs.has(entry.slug));
  const errors = [...baselineProblems(base, next), ...duplicateProblems(base, added)];
  if (added.length > MAX_NEW_ENTRIES) errors.push(`at most ${MAX_NEW_ENTRIES} new entries are allowed per run (got ${added.length})`);
  for (const entry of added) errors.push(...validateEntry(entry, context));
  return { added, errors };
}
