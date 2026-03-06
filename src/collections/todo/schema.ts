import type { z } from 'zod';

import { todoSelectSchema } from '@/db/schemas/todo';

export const todoRowSchema = todoSelectSchema;
export type TodoRow = z.infer<typeof todoRowSchema>;
