import { createCollection, createLiveQueryCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { todoRowSchema } from '@/collections/todo/schema';

export const createTodoCollection = (ctx: CollectionFactoryContext) => {
  const todoSourceCollection = createCollection(
    queryCollectionOptions({
      id: 'todo-source',
      queryKey: ['collection', 'todo'],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.todo.get.query(),
      schema: todoRowSchema,
      getKey: (item) => item.id,
    })
  );

  return createLiveQueryCollection({
    id: 'todo-live',
    query: (q) =>
      q
        .from({ todo: todoSourceCollection })
        .orderBy(({ todo }) => todo.id)
        .select(({ todo }) => ({ ...todo })),
    getKey: (item) => item.id,

    onInsert: async ({ transaction }) => {
      await Promise.all(
        transaction.mutations.map(async (mutation) => {
          await ctx.trpcClient.todo.post.mutate({
            id: mutation.modified.id,
            value: mutation.modified.value,
            completed: mutation.modified.completed,
          });
        })
      );
      await todoSourceCollection.utils.refetch();
    },
    onUpdate: async ({ transaction }) => {
      await Promise.all(
        transaction.mutations.map(async (mutation) => {
          await ctx.trpcClient.todo.update.mutate({
            id: String(mutation.key),
            completed: mutation.modified.completed,
          });
        })
      );
      await todoSourceCollection.utils.refetch();
    },
    onDelete: async ({ transaction }) => {
      await Promise.all(
        transaction.mutations.map(async (mutation) => {
          await ctx.trpcClient.todo.delete.mutate({
            id: String(mutation.key),
          });
        })
      );
      await todoSourceCollection.utils.refetch();
    },
  });
};

export type TodoCollection = ReturnType<typeof createTodoCollection>;
