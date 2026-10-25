import { z } from 'zod';

/**
 * Database connection config, kept independent from auth/storage/PORT
 * validation so the migration runner only needs database credentials.
 *
 * Cloud (Neon): set DATABASE_URL (pooled endpoint) for queries and
 * DATABASE_URL_UNPOOLED (direct endpoint) for migrations and the sync
 * listener. Local development: fall back to the POSTGRES_* fields.
 */

const dbFields = z.object({
  POSTGRES_HOST: z.string().min(1).trim(),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535),
  POSTGRES_USER: z.string().min(1).trim(),
  POSTGRES_PASSWORD: z.string().min(1).trim(),
  POSTGRES_DB: z.string().min(1).trim(),
  POSTGRES_SSL: z.stringbool(),
});

export type DbConnection =
  | { connectionString: string }
  | {
      host: string;
      port: number;
      user: string;
      password: string;
      database: string;
      ssl: boolean;
    };

function toConnection(fields: z.infer<typeof dbFields>): DbConnection {
  return {
    host: fields.POSTGRES_HOST,
    port: fields.POSTGRES_PORT,
    user: fields.POSTGRES_USER,
    password: fields.POSTGRES_PASSWORD,
    database: fields.POSTGRES_DB,
    ssl: fields.POSTGRES_SSL,
  };
}

function fromEnv(): { pooled: DbConnection; direct: DbConnection } {
  const url = process.env.DATABASE_URL?.trim() || undefined;
  const directUrl = process.env.DATABASE_URL_UNPOOLED?.trim() || undefined;
  const fields = dbFields.safeParse({
    POSTGRES_HOST: process.env.POSTGRES_HOST,
    POSTGRES_PORT: process.env.POSTGRES_PORT,
    POSTGRES_USER: process.env.POSTGRES_USER,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
    POSTGRES_DB: process.env.POSTGRES_DB,
    POSTGRES_SSL: process.env.POSTGRES_SSL,
  });

  if (url) {
    // Never silently reuse the pooled URL for direct work (LISTEN, migrations).
    if (directUrl) {
      return {
        pooled: { connectionString: url },
        direct: { connectionString: directUrl },
      };
    }
    if (fields.success) {
      return {
        pooled: { connectionString: url },
        direct: toConnection(fields.data),
      };
    }
    throw new Error(
      'DATABASE_URL is set but neither DATABASE_URL_UNPOOLED nor the POSTGRES_* variables are; set the direct Neon endpoint for migrations and the sync listener.'
    );
  }
  if (!fields.success) {
    throw new Error(
      'Database not configured: set DATABASE_URL (cloud) or the POSTGRES_* variables (local).'
    );
  }
  const connection = toConnection(fields.data);
  // The direct URL always wins for direct work, even without a pooled URL set.
  return {
    pooled: connection,
    direct: directUrl ? { connectionString: directUrl } : connection,
  };
}

export const dbEnv = fromEnv();
