import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { user } from '@/db/schemas/auth';
import { tokenTemplateRoleEnum } from '@/db/schemas/enums';
import { tokenTemplate } from '@/db/schemas/token-template';

export const tokenTemplateMember = pgTable(
  'token_template_member',
  {
    templateId: text()
      .notNull()
      .references(() => tokenTemplate.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: tokenTemplateRoleEnum().default('viewer').notNull(),
    joinedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.templateId, table.userId] }),
    index('token_template_member_user_id_idx').on(table.userId),
  ]
);
