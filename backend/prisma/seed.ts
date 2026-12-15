import { hashPassword } from '../src/lib/password.js';
import { loadEnv } from '../src/config/env.js';
import { createPrismaClient } from '../src/lib/prisma.js';

/**
 * Development seed.
 *
 * There is no registration: people join a workspace by being added to it, so
 * exercising the membership screens by hand needs two accounts. The first
 * signs in and owns a workspace; the second is the account being added.
 *
 * Integration tests do not use this seed; they create users directly through
 * Prisma.
 *
 * Run with: npm run db:seed -w backend
 */

const DEMO_EMAIL = 'demo@worknest.local';
const DEMO_PASSWORD = 'worknest-demo';
const TEAMMATE_EMAIL = 'teammate@worknest.local';
const TEAMMATE_PASSWORD = 'worknest-teammate';

async function main(): Promise<void> {
  const env = loadEnv();

  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Refusing to seed: this script creates accounts with publicly known passwords.',
    );
  }

  const prisma = createPrismaClient(env.DATABASE_URL);

  try {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    // Seeded accounts are created verified and repaired on re-seed: the demo
    // data must bypass the login gate, and an older database that already has
    // these rows must not lock them out either.
    const verifiedAt = new Date();

    const user = await prisma.user.upsert({
      where: { email: DEMO_EMAIL },
      update: { passwordHash, emailVerifiedAt: verifiedAt, deactivatedAt: null },
      create: {
        email: DEMO_EMAIL,
        passwordHash,
        displayName: 'Demo User',
        emailVerifiedAt: verifiedAt,
      },
    });

    const teammatePasswordHash = await hashPassword(TEAMMATE_PASSWORD);

    const teammate = await prisma.user.upsert({
      where: { email: TEAMMATE_EMAIL },
      update: {
        passwordHash: teammatePasswordHash,
        emailVerifiedAt: verifiedAt,
        deactivatedAt: null,
      },
      create: {
        email: TEAMMATE_EMAIL,
        passwordHash: teammatePasswordHash,
        displayName: 'Teammate User',
        emailVerifiedAt: verifiedAt,
      },
    });

    console.log(`Seeded ${user.email} (password: ${DEMO_PASSWORD}). Local development only.`);
    console.log(
      `Seeded ${teammate.email} (password: ${TEAMMATE_PASSWORD}). Local development only.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

await main();
