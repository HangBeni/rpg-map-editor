import { createTrpcChangeBus } from 'trpc-db-collection/server';

export const { publish: publishCollectionChange, changes: collectionChanges } =
  createTrpcChangeBus();
