import type { QueryCollectionUtils } from '@tanstack/query-db-collection';

import { MAX_KEYED_REFRESH_IDS } from '@/utils/refetch-channels';

/**
 * Reconcile optimistic rows with authorized server reads, including bumped
 * versions and rows that are no longer readable.
 *
 * `confirm(keyOrKeys)` follows a successful mutation; `refresh(key?)` handles change
 * events, with no key requesting a full snapshot. Row-read failures fall back
 * to a snapshot. Callers handle rejected refreshes; confirm reports and throws
 * if its fallback fails. Both clear the reported error on success.
 */
export function createRowRefresh<Row extends { id: string }>(
  collection: {
    status: string;
    preload: () => Promise<void>;
    base: { has: (key: string) => boolean };
    utils: Pick<
      QueryCollectionUtils<Row, string>,
      'refetch' | 'writeUpsert' | 'writeDelete' | 'writeBatch'
    >;
  },
  getRows: (keys: string[]) => Promise<Row[]>,
  reportError: (error: unknown) => void
) {
  const keys = new Set<string>();
  let snapshot = false;
  let running: Promise<void> | undefined;
  let rowReads = Promise.resolve();
  // Serialize batches and snapshots so older responses cannot overwrite newer rows.
  const readRows = (requestedKeys?: string[]) => {
    const result = rowReads.then(async () => {
      if (collection.status === 'cleaned-up') return;
      if (!requestedKeys) {
        await collection.utils.refetch({ throwOnError: true });
        return;
      }
      const rows = await getRows(requestedKeys);
      if (collection.status === 'cleaned-up') return;
      const returnedKeys = new Set(rows.map((row) => row.id));
      const removedKeys = requestedKeys.filter(
        (key) => !returnedKeys.has(key) && collection.base.has(key)
      );
      await collection.utils.writeBatch(() => {
        if (rows.length) void collection.utils.writeUpsert(rows);
        if (removedKeys.length) void collection.utils.writeDelete(removedKeys);
      });
    });
    rowReads = result.catch(() => undefined);
    return result;
  };
  function refresh(key?: string): Promise<void> {
    if (collection.status === 'cleaned-up') return Promise.resolve();
    if (key === undefined) snapshot = true;
    else keys.add(key);
    running ??= Promise.resolve().then(async () => {
      try {
        if (collection.status === 'idle' || collection.status === 'loading')
          await collection.preload();
        do {
          while (snapshot || keys.size) {
            if (collection.status === 'cleaned-up') return;
            if (snapshot || keys.size > MAX_KEYED_REFRESH_IDS) {
              snapshot = false;
              keys.clear();
              await readRows();
            } else {
              const nextKeys = [...keys];
              keys.clear();
              try {
                await readRows(nextKeys);
              } catch {
                snapshot = true;
                continue;
              }
            }
          }
          reportError(null);
        } while (snapshot || keys.size);
      } finally {
        running = undefined;
      }
    });
    return running;
  }
  return {
    refresh,
    async confirm(keyOrKeys: string | string[]) {
      try {
        await readRows(typeof keyOrKeys === 'string' ? [keyOrKeys] : keyOrKeys);
      } catch {
        try {
          if (collection.status === 'cleaned-up') return;
          await readRows();
        } catch (error) {
          reportError(error);
          throw error;
        }
      }
      reportError(null);
    },
  };
}
