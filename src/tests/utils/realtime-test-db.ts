import type { DbConnection } from '@/utils/db-env';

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
