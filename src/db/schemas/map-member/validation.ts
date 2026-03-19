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

export const mapMemberInsertSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: mapRoleSchema.optional(),
});

export const mapMemberUpdateSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: mapRoleSchema,
});

export const mapMemberDeleteSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
});
