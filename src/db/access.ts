import { and, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  gameSession,
  map,
  mapMember,
  sessionMember,
  tokenTemplate,
  tokenTemplateMember,
} from '@/db/schema';
import type { MapRole, TokenTemplateRole } from '@/db/schemas/enums/validation';
import { sessionRemainingMsSql } from '@/db/session-time';

interface MapAccess {
  kind: 'saved' | 'play';
  memberRole: MapRole | null;
  ownerId: string;
  public: boolean;
}

export function resolveMapAccessRole(
  accessibleMap: MapAccess,
  userId: string
): MapRole | null {
  // Play maps must go through resolveSessionAccess, even for their owner.
  if (accessibleMap.kind === 'play') return null;
  if (accessibleMap.ownerId === userId) return 'owner';
  if (accessibleMap.memberRole) return accessibleMap.memberRole;
  if (accessibleMap.public) return 'viewer';
  return null;
}

export async function resolveSessionAccess(
  userId: string,
  selectedMap: Pick<typeof map.$inferSelect, 'kind' | 'sessionId'>,
  connection: Pick<typeof db, 'select'> = db
) {
  if (selectedMap.kind !== 'play') return null;
  if (!selectedMap.sessionId)
    return { allowed: false, reason: 'not_member' } as const;

  const [access] = await connection
    .select({
      session: gameSession,
      role: sessionMember.role,
      expiresInMs: sessionRemainingMsSql,
    })
    .from(gameSession)
    .innerJoin(
      sessionMember,
      and(
        eq(sessionMember.sessionId, gameSession.id),
        eq(sessionMember.userId, userId)
      )
    )
    .where(eq(gameSession.id, selectedMap.sessionId))
    .limit(1);

  if (!access) return { allowed: false, reason: 'not_member' } as const;
  if (access.expiresInMs <= 0)
    return {
      allowed: false,
      reason: 'expired',
      expiresAt: access.session.expiresAt,
    } as const;
  return { allowed: true, ...access } as const;
}

export const getMapAccessRole = async (
  mapId: string,
  userId: string
): Promise<MapRole | null> => {
  const [accessibleMap] = await db
    .select({
      kind: map.kind,
      sessionId: map.sessionId,
      memberRole: mapMember.role,
      ownerId: map.ownerId,
      public: map.public,
    })
    .from(map)
    .leftJoin(
      mapMember,
      and(eq(mapMember.mapId, map.id), eq(mapMember.userId, userId))
    )
    .where(eq(map.id, mapId))
    .limit(1);

  if (!accessibleMap) return null;
  if (accessibleMap.kind === 'play') {
    const access = await resolveSessionAccess(userId, accessibleMap);
    return access?.allowed ? access.role : null;
  }
  return resolveMapAccessRole(accessibleMap, userId);
};

export const hasMapAccess = async (mapId: string, userId: string) => {
  return !!(await getMapAccessRole(mapId, userId));
};

export const hasMapWriteAccess = async (mapId: string, userId: string) => {
  const role = await getMapAccessRole(mapId, userId);
  return role === 'owner' || role === 'gm';
};

export const isMapOwner = async (mapId: string, userId: string) => {
  return (await getMapAccessRole(mapId, userId)) === 'owner';
};

export const getTokenTemplateAccess = async (
  templateId: string,
  userId: string
): Promise<{ role: TokenTemplateRole; version: number } | null> => {
  const [row] = await db
    .select({
      createdBy: tokenTemplate.createdBy,
      public: tokenTemplate.public,
      memberRole: tokenTemplateMember.role,
      version: tokenTemplate.version,
    })
    .from(tokenTemplate)
    .leftJoin(
      tokenTemplateMember,
      and(
        eq(tokenTemplateMember.templateId, tokenTemplate.id),
        eq(tokenTemplateMember.userId, userId)
      )
    )
    .where(eq(tokenTemplate.id, templateId))
    .limit(1);

  if (!row) return null;
  const role =
    row.createdBy === userId
      ? 'owner'
      : (row.memberRole ?? (row.public ? 'viewer' : null));
  return role ? { role, version: row.version } : null;
};

export const getTokenTemplateAccessRole = async (
  templateId: string,
  userId: string
): Promise<TokenTemplateRole | null> =>
  (await getTokenTemplateAccess(templateId, userId))?.role ?? null;
