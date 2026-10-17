// In-process change bus. Assumes a single server instance; multi-instance
// deployments would need a shared bus (e.g. Redis pub/sub).
import { createTrpcChangeBus } from 'trpc-db-collection/server';

export const { publish: publishCollectionChange, changes: collectionChanges } =
  createTrpcChangeBus();
