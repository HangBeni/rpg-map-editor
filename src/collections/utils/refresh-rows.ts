import type { QueryCollectionUtils } from '@tanstack/query-db-collection';

/**
 * Keeps local rows in sync with the server.
 *
 * Mutations are optimistic, so after a tRPC call the local row can be stale
 * (the server bumps `version`, or the write was rejected and the row must
 * roll back).
 *
 * - `confirm(key)`: call after each mutation. Re-reads that one row from the
 *   server and writes it back. Falls back to a full refetch if the read fails.
 * - `refresh(key?)`: call when the channel reports a change. No key = full
 *   refetch, key = re-read that row. Concurrent calls join one loop.
 *
 * `reportError` gets `null` on success, or the error when even the fallback
 * refetch fails.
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
  // Rows queued for re-read by refresh(key).
  const keys = new Set<string>();
  // When set, do a full refetch instead of reading rows.
  let snapshot = false;
  // The in-flight loop; new requests join it.
  let running: Promise<void> | undefined;
  // Runs row reads one at a time.
  let rowReads = Promise.resolve();
  // Write the row back; if the server no longer has it, remove it locally.
  const applyRow = async (key: string, row: Row | null) => {
    if (collection.status === 'cleaned-up') return;
    if (row) await collection.utils.writeUpsert(row);
    else if (collection.base.has(key)) await collection.utils.writeDelete(key);
  };
  // Re-read one row from the server and apply it. Reads run in order; a
  // failure doesn't block later reads.
  const readRow = (key: string) => {
    const result = rowReads.then(async () => {
      if (collection.status === 'cleaned-up') return;
      await applyRow(key, await getOne(key));
    });
    rowReads = result.catch(() => undefined);
    return result;
  };
  // Batches refresh requests into one loop. A failed row read falls back to
  // a full refetch on the next pass.
  function refresh(key?: string): Promise<void> {
    if (collection.status === 'cleaned-up') return Promise.resolve();
    if (key === undefined) snapshot = true;
    else keys.add(key);
    running ??= Promise.resolve()
      .then(async () => {
        // Load the initial data first if it isn't loaded yet.
        if (collection.status === 'idle' || collection.status === 'loading')
          await collection.preload();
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
      })
      .finally(() => {
        running = undefined;
      });
    return running;
  }
  return {
    refresh,
    // Re-read the one row a mutation touched. Falls back to a full refetch
    // if the read fails; reports the error only if that also fails.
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
