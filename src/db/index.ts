import { drizzle, type NodePgClient } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { dbEnv } from '@/utils/db-env';

import * as schema from './schema';

/**
 * Cache the database connection in development. This avoids creating a new connection on every HMR
 * update.
 */
const globalForDb = globalThis as unknown as {
  pool: NodePgClient;
};

const pool =
  globalForDb.pool ??
  new Pool({
    ...dbEnv.pooled,
    // Serverless-friendly limits: small per-instance pool, bounded wait,
    // idle connections released before Vercel suspension.
    max: 5,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 20_000,
  });

if (process.env.NODE_ENV !== 'production') {
  globalForDb.pool = pool;
}

export const db = drizzle({
  client: pool,
  schema,
  logger: process.env.NODE_ENV === 'development',
  casing: 'snake_case',
});

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
