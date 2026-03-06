import { boolean, pgTable, varchar } from 'drizzle-orm/pg-core';
import { createSelectSchema } from 'drizzle-zod';
import { ulid } from 'ulidx';
import { z } from 'zod';

export const todo = pgTable('todo', {
  id: varchar().primaryKey().$defaultFn(ulid),
  value: varchar().notNull(),
  completed: boolean().notNull().default(false),
});

export const todoSelectSchema = createSelectSchema(todo, {
  id: z.string().min(1).trim(),
  value: z.string().min(1).trim(),
  completed: z.boolean(),
});
export type Todo = z.infer<typeof todoSelectSchema>;

export const todoInsertSchema = z.object({
  id: z.string().min(1).optional(),
  value: z.string().min(1).trim(),
  completed: z.boolean().optional(),
});

export const todoUpdateSchema = z.object({
  id: z.string().min(1),
  completed: z.boolean(),
});

export const todoDeleteSchema = z.object({
  id: z.string().min(1),
});
