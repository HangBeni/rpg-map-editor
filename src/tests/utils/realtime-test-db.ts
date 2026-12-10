import { Client } from 'pg';

import type { DbConnection } from '@/utils/db-env';

export async function connectRealtimeTestDb(testUrl: string): Promise<Client> {
  const client = new Client({ connectionString: testUrl });
  await client.connect();
  const { rows } = await client.query<{ name: string }>(
    'SELECT current_database() AS name'
  );
  if (!rows[0]?.name.endsWith('_test')) {
    await client.end();
    throw new Error('The realtime test database name must end with _test');
  }
  return client;
}

export function assertRealtimeTestConnections(
  testUrl: string,
  connections: { pooled: DbConnection; direct: DbConnection }
) {
  for (const connection of [connections.pooled, connections.direct]) {
    if (
      !('connectionString' in connection) ||
      connection.connectionString !== testUrl
    )
      throw new Error(
        'Realtime test database configuration was loaded earlier; run this check in a separate process'
      );
  }
}
