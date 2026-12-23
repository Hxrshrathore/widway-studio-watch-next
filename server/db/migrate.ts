import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { getNeonDatabaseUrl } from '../config.ts';

export async function runNeonMigrations(): Promise<{ statementsApplied: number }> {
  const url = getNeonDatabaseUrl();
  if (!url) {
    throw new Error('NEON_DATABASE_URL (or DATABASE_URL) is not set in the environment.');
  }
  const sql = neon(url);
  const schemaPath = path.resolve(process.cwd(), 'server/db/schema.sql');
  const raw = fs.readFileSync(schemaPath, 'utf8');

  const statements = raw
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) =>
      s
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean);

  for (const stmt of statements) {
    await sql.query(stmt);
  }

  return { statementsApplied: statements.length };
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(process.cwd(), 'server/db/migrate.ts');

if (isDirectRun) {
  runNeonMigrations()
    .then(({ statementsApplied }) => {
      console.log(`NeonDB schema migration complete (${statementsApplied} statements applied).`);
    })
    .catch((err) => {
      console.error('Migration failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
