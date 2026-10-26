import { defineConfig } from 'drizzle-kit';

import { dbEnv } from '@/utils/db-env';

// Migrations always run against the direct endpoint, never the pooled one.
const direct =
  'connectionString' in dbEnv.direct
    ? { url: dbEnv.direct.connectionString }
    : {
        host: dbEnv.direct.host,
        port: dbEnv.direct.port,
        user: dbEnv.direct.user,
        password: dbEnv.direct.password,
        database: dbEnv.direct.database,
        // drizzle-kit reads `ssl` (not `sslmode`); a missing key defaults to `{}`
        // which turns SSL on. `false` disables it, `'require'` accepts self-signed certs.
        ssl: dbEnv.direct.ssl ? ('require' as const) : false,
      };

export default defineConfig({
  out: './migrations',
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  casing: 'snake_case',
  dbCredentials: direct,
});
