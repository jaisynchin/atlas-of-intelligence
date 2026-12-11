/**
 * Runs after the AI drafting step of the weekly update workflow. It trusts nothing the
 * agent produced: it compares the proposed dataset with the committed one, applies the
 * rules in shared/src/entryRules.ts, re-checks every source URL, and only then writes a
 * migration containing the new entries. Exits non-zero (publishing nothing) on any problem.
 *
 * Usage: npx tsx scripts/weekly-update.ts
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isAllowedSource, validateBatch } from '../shared/src/entryRules';
import type { SeedEntry } from '../shared/src/index';
import { buildSeedSql } from './seed-sql';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = resolve(ROOT, 'worker/migrations');
const BASE_COPY = resolve(ROOT, 'shared/src/.base-data.ts');
const FETCH_TIMEOUT_MS = 20_000;
const MAX_PAGE_CHARS = 2_000_000;
/** Statuses that mean "reachable, but the site blocks automated clients" (e.g. bot protection). */
const BOT_BLOCKED_STATUSES = new Set([401, 403, 429]);
const USER_AGENT = 'atlas-of-intelligence-updater (+https://github.com/jaisynchin/atlas-of-intelligence)';

async function loadEntries(file: string): Promise<readonly SeedEntry[]> {
  const module = (await import(pathToFileURL(file).href)) as { SEED_ENTRIES: readonly SeedEntry[] };
  return module.SEED_ENTRIES;
}

async function loadCommittedEntries(): Promise<readonly SeedEntry[]> {
  const committed = execFileSync('git', ['show', 'HEAD:shared/src/data.ts'], { cwd: ROOT, encoding: 'utf8' });
  writeFileSync(BASE_COPY, committed, 'utf8');
  try {
    return await loadEntries(BASE_COPY);
  } finally {
    rmSync(BASE_COPY, { force: true });
  }
}

function loadAllowedHosts(): string[] {
  const parsed = JSON.parse(readFileSync(resolve(ROOT, 'scripts/source-allowlist.json'), 'utf8')) as { hosts: string[] };
  return parsed.hosts;
}

/** Words from the organisation name that should appear on the cited page. */
function orgKeywords(org: string): string[] {
  return org.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 3);
}

/** Returns a problem description, or null when the cited page checks out. */
async function checkSource(entry: SeedEntry, allowedHosts: readonly string[]): Promise<string | null> {
  let response: Response;
  try {
    response = await fetch(entry.url, {
      redirect: 'follow',
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    return `${entry.slug}: could not fetch ${entry.url} (${error instanceof Error ? error.message : String(error)})`;
  }
  if (!isAllowedSource(response.url, allowedHosts)) return `${entry.slug}: ${entry.url} redirected to a non-allowed host (${response.url})`;
  if (BOT_BLOCKED_STATUSES.has(response.status)) {
    console.warn(`${entry.slug}: ${entry.url} blocks automated clients (HTTP ${response.status}); content check skipped`);
    return null;
  }
  if (!response.ok) return `${entry.slug}: ${entry.url} returned HTTP ${response.status}`;
  const page = (await response.text()).slice(0, MAX_PAGE_CHARS).toLowerCase();
  const mentionsOrg = orgKeywords(entry.org).some((word) => page.includes(word));
  const mentionsTitle = page.includes(entry.title.toLowerCase());
  return mentionsOrg || mentionsTitle ? null : `${entry.slug}: cited page mentions neither "${entry.org}" nor the title`;
}

function nextMigrationPath(): string {
  const numbers = readdirSync(MIGRATIONS_DIR)
    .map((name) => /^(\d+)_/.exec(name)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number);
  const next = String(Math.max(0, ...numbers) + 1).padStart(4, '0');
  return resolve(MIGRATIONS_DIR, `${next}_weekly_${new Date().toISOString().slice(0, 10)}.sql`);
}

function setOutputs(values: Record<string, string>): void {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  appendFileSync(file, Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(''));
}

function fail(problems: readonly string[]): never {
  console.error('Weekly update rejected:');
  for (const problem of problems) console.error(`  - ${problem}`);
  setOutputs({ changed: 'false' });
  process.exit(1);
}

async function main(): Promise<void> {
  const allowedHosts = loadAllowedHosts();
  const [base, next] = await Promise.all([loadCommittedEntries(), loadEntries(resolve(ROOT, 'shared/src/data.ts'))]);
  const { added, errors } = validateBatch(base, next, { now: new Date(), allowedHosts });
  if (errors.length > 0) fail(errors);
  if (added.length === 0) {
    console.info('No new milestones proposed; nothing to publish.');
    setOutputs({ changed: 'false' });
    return;
  }
  const sourceProblems = (await Promise.all(added.map((entry) => checkSource(entry, allowedHosts)))).filter((p): p is string => p !== null);
  if (sourceProblems.length > 0) fail(sourceProblems);
  const migration = nextMigrationPath();
  writeFileSync(migration, buildSeedSql(added, 'scripts/weekly-update.ts'), 'utf8');
  console.info(`Validated ${added.length} new milestone(s): ${added.map((entry) => entry.slug).join(', ')}`);
  console.info(`Wrote ${migration}`);
  setOutputs({ changed: 'true', slugs: added.map((entry) => entry.slug).join(', ') });
}

await main();
