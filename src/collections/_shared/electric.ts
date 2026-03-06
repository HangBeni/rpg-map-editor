import type { Collection } from '@tanstack/db';
import type { ElectricCollectionUtils } from '@tanstack/electric-db-collection';

export const DEFAULT_ELECTRIC_TXID_TIMEOUT_MS = 5000;

export const getElectricShapeUrl = () => {
  if (typeof window === 'undefined') {
    return `http://localhost:${process.env.PORT ?? 3000}/api/electric/shape`;
  }

  return `${window.location.origin}/api/electric/shape`;
};

export const waitForElectricTxid = async (
  collection: Collection<
    Record<string, unknown>,
    string | number,
    ElectricCollectionUtils
  >,
  txid: number,
  timeout = DEFAULT_ELECTRIC_TXID_TIMEOUT_MS
) => {
  await collection.utils.awaitTxId(txid, timeout);
};
