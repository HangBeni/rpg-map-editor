import { z } from 'zod';

import { mapRoleSchema } from '../enums/validation';

export const mapMemberSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: mapRoleSchema,
  joinedAt: z.date(),
});

export type MapMember = z.infer<typeof mapMemberSchema>;

export const mapMemberListSchema = z.object({
  mapId: z.string().min(1),
});

export const mapMemberUpsertSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: mapRoleSchema.default('player'),
});

export const mapMemberDeleteSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
});

export const mapMemberInsertSchema = mapMemberUpsertSchema;
export const mapMemberUpdateSchema = mapMemberUpsertSchema;

export type MapMemberList = z.infer<typeof mapMemberListSchema>;
export type MapMemberUpsert = z.infer<typeof mapMemberUpsertSchema>;
export type MapMemberDelete = z.infer<typeof mapMemberDeleteSchema>;
