/**
 * Generates worker/migrations/0002_seed.sql from the curated dataset in
 * shared/src/data.ts. Re-run after editing the dataset: npm run db:generate-seed
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_ENTRIES } from '../shared/src/index';
import { buildSeedSql } from './seed-sql';

const OUTPUT = resolve(dirname(fileURLToPath(import.meta.url)), '../worker/migrations/0002_seed.sql');

writeFileSync(OUTPUT, buildSeedSql(SEED_ENTRIES, 'scripts/generate-seed.ts'), 'utf8');
console.info(`Wrote ${SEED_ENTRIES.length} entries to ${OUTPUT}`);
