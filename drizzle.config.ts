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
        sslmode: dbEnv.direct.ssl ? 'require' : 'disable',
      };

export default defineConfig({
  out: './migrations',
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  casing: 'snake_case',
  dbCredentials: direct,
});
