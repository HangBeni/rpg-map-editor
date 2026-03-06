import type { z } from 'zod';

import { noteSchema } from '@/db/schemas/note';

export const noteRowSchema = noteSchema;
export type NoteRow = z.infer<typeof noteRowSchema>;
