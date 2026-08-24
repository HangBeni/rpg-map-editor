import { z } from 'zod';

export const mapPresenceSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  connectionId: z.uuid(),
  username: z.string().min(1),
  lastSeenAt: z.date(),
});

export const mapPresenceConnectionSchema = mapPresenceSchema.pick({
  mapId: true,
  connectionId: true,
});

export const mapPresenceListSchema = mapPresenceSchema.pick({ mapId: true });

export type MapPresence = z.infer<typeof mapPresenceSchema>;
export type MapPresenceConnection = z.infer<typeof mapPresenceConnectionSchema>;
