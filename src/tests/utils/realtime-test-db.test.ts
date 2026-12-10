import { expect, test } from 'bun:test';

import { assertRealtimeTestConnections } from './realtime-test-db';

test('realtime checks reject cached database connections from another configuration', () => {
  const testUrl = 'postgresql://localhost/realm_test';
  const match = { connectionString: testUrl };
  expect(() =>
    assertRealtimeTestConnections(testUrl, { pooled: match, direct: match })
  ).not.toThrow();
  expect(() =>
    assertRealtimeTestConnections(testUrl, {
      pooled: { connectionString: 'postgresql://localhost/application' },
      direct: match,
    })
  ).toThrow('separate process');
  expect(() =>
    assertRealtimeTestConnections(testUrl, {
      pooled: match,
      direct: {
        host: 'localhost',
        port: 5432,
        user: 'test',
        password: 'test',
        database: 'application',
        ssl: false,
      },
    })
  ).toThrow('separate process');
});
