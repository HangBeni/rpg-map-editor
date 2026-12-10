import { expect, test } from 'bun:test';

import { createRefreshErrorTracker } from '@/hooks/use-refresh-error';

test('a slow reconnect cannot clear a newer refresh failure', async () => {
  const reports: unknown[] = [];
  const tracker = createRefreshErrorTracker((error) => reports.push(error));
  const reset = Promise.withResolvers<void>();
  const olderReset = tracker.run(true, () => reset.promise);
  const failure = new Error('new refresh failed');
  await tracker.run(false, () => Promise.reject(failure));
  reset.resolve();
  await olderReset;
  expect(reports).toEqual([failure]);
});

test('a successful reconnect supersedes an older in-flight failure', async () => {
  const reports: unknown[] = [];
  const tracker = createRefreshErrorTracker((error) => reports.push(error));
  const pending = Promise.withResolvers<void>();
  const olderRefresh = tracker.run(false, () => pending.promise);
  await tracker.run(true, async () => {});
  pending.reject(new Error('old refresh failed'));
  await olderRefresh;
  expect(reports).toEqual([null]);
});

test('only a successful full refresh clears an earlier failure', async () => {
  const reports: unknown[] = [];
  const tracker = createRefreshErrorTracker((error) => reports.push(error));
  const failure = new Error('refresh failed');
  await tracker.run(false, () => Promise.reject(failure));
  await tracker.run(false, async () => {});
  expect(reports).toEqual([failure]);
  await tracker.run(true, async () => {});
  expect(reports).toEqual([failure, null]);
});

test('a stopped scope ignores in-flight refresh results', async () => {
  const reports: unknown[] = [];
  const tracker = createRefreshErrorTracker((error) => reports.push(error));
  const pending = Promise.withResolvers<void>();
  const refresh = tracker.run(false, () => pending.promise);
  tracker.stop();
  pending.reject(new Error('old scope failed'));
  await refresh;
  expect(reports).toEqual([]);
});
