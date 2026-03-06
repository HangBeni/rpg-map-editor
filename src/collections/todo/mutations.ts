import { ulid } from 'ulidx';

import type { TodoCollection } from '@/collections/todo/collection';

export const addTodo = async (collection: TodoCollection, value: string) => {
  const tx = collection.insert({
    id: ulid(),
    value,
    completed: false,
  });

  await tx.isPersisted.promise;
};

export const toggleTodo = async (
  collection: TodoCollection,
  id: string,
  completed: boolean
) => {
  const tx = collection.update(id, (draft) => {
    draft.completed = completed;
  });

  await tx.isPersisted.promise;
};

export const removeTodo = async (collection: TodoCollection, id: string) => {
  const tx = collection.delete(id);
  await tx.isPersisted.promise;
};
