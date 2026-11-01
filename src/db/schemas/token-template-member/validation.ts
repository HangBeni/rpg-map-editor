import { createInsertSchema } from 'drizzle-zod';
import z from 'zod';

import { tokenTemplateRoleSchema } from '@/db/schemas/enums/validation';

import { tokenTemplateMember } from './index';

export const tokenTemplateMemberSchema = createInsertSchema(
  tokenTemplateMember,
  {
    role: tokenTemplateRoleSchema,
  }
);

export const tokenTemplateMemberUpsertSchema = z.object({
  templateId: z.string().min(1),
  userId: z.string().min(1),
  role: tokenTemplateRoleSchema.default('viewer'),
});

export const tokenTemplateMemberDeleteSchema = z.object({
  templateId: z.string().min(1),
  userId: z.string().min(1),
});

export type TokenTemplateMemberUpsert = z.infer<
  typeof tokenTemplateMemberUpsertSchema
>;
