import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from 'pg';

import { E2E_DATABASE_URL } from '../../e2e/env.js';
import { createPrismaClient } from '../src/lib/prisma.js';
import { assertIsTestDatabase } from '../src/test/db/test-env.js';

/**
 * Prepares the disposable database the browser suite owns.
 *
 * The database is created once, migrated with the normal Prisma path, then
 * emptied and seeded on every run. Only application tables are truncated; the
 * migration history stays, so repeated runs do not replay migrations.
 *
 * Run with: npm run e2e:db -w backend
 */

const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function databaseName(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\//, '');
  } catch {
    throw new Error('E2E_DATABASE_URL is not a valid URL.');
  }
}

function quoteIdentifier(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

async function ensureDatabase(url: string): Promise<string> {
  const name = databaseName(url);
  const maintenanceUrl = new URL(url);
  maintenanceUrl.pathname = '/postgres';

  const client = new Client({ connectionString: maintenanceUrl.toString() });

  await client.connect();

  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);

    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${quoteIdentifier(name)}`);
      console.log(`Created database ${name}.`);
    } else {
      console.log(`Database ${name} already exists.`);
    }
  } finally {
    await client.end();
  }

  return name;
}

const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');

function runPrisma(args: string[], url: string): void {
  // Run the CLI's JavaScript entry with the current Node binary. Spawning the
  // `npx` shim directly fails on Windows with EINVAL, and a shell would make
  // quoting another thing to get wrong.
  execFileSync(process.execPath, [prismaCli, ...args], {
    cwd: backendDirectory,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}

async function resetData(url: string): Promise<void> {
  const prisma = createPrismaClient(url);

  try {
    // Static SQL, not user input. CASCADE follows the foreign keys; starting
    // from every table makes the order explicit and keeps the intent readable.
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "Session", "Task", "Project", "Membership", "Workspace", "User" RESTART IDENTITY CASCADE',
    );
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  const url = E2E_DATABASE_URL;

  // The shared guard refuses any database whose name does not end in `_test`.
  assertIsTestDatabase(url);

  const name = await ensureDatabase(url);
  console.log(`Applying migrations to ${name}...`);
  runPrisma(['migrate', 'deploy'], url);

  console.log('Resetting application data...');
  await resetData(url);

  console.log('Seeding demo accounts...');
  runPrisma(['db', 'seed'], url);

  console.log('');
  console.log('E2E database ready.');
  console.log(`  database: ${name}`);
  console.log('  sign in:  demo@worknest.local / worknest-demo');
  console.log('            teammate@worknest.local / worknest-teammate');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
