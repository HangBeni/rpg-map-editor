import type { QueryCollectionUtils } from '@tanstack/query-db-collection';

/**
 * Reconcile optimistic rows with authorized server reads, including bumped
 * versions and rows that are no longer readable.
 *
 * `confirm(key)` follows a successful mutation; `refresh(key?)` handles change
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
      'refetch' | 'writeUpsert' | 'writeDelete'
    >;
  },
  getOne: (key: string) => Promise<Row | null>,
  reportError: (error: unknown) => void
) {
  const keys = new Set<string>();
  let snapshot = false;
  let running: Promise<void> | undefined;
  let rowReads = Promise.resolve();
  const applyRow = async (key: string, row: Row | null) => {
    if (collection.status === 'cleaned-up') return;
    if (row) await collection.utils.writeUpsert(row);
    else if (collection.base.has(key)) await collection.utils.writeDelete(key);
  };
  // Serialize reads so an older response cannot overwrite a newer row.
  const readRow = (key: string) => {
    const result = rowReads.then(async () => {
      if (collection.status === 'cleaned-up') return;
      await applyRow(key, await getOne(key));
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
            if (snapshot) {
              snapshot = false;
              keys.clear();
              await collection.utils.refetch({ throwOnError: true });
            } else {
              const nextKey = keys.values().next().value!;
              keys.delete(nextKey);
              try {
                await readRow(nextKey);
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
    async confirm(key: string) {
      try {
        await readRow(key);
      } catch {
        try {
          if (collection.status === 'cleaned-up') return;
          await collection.utils.refetch({ throwOnError: true });
        } catch (error) {
          reportError(error);
          throw error;
        }
      }
      reportError(null);
    },
  };
}
