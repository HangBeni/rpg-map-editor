import type { TokenInstance } from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';

export function createOptimisticTokenInstance({
  id,
  mapId,
  posX,
  posY,
  template,
  userId,
}: {
  id: string;
  mapId: string;
  posX: number;
  posY: number;
  template: TokenTemplateWithAsset;
  userId: string | null;
}): TokenInstance {
  const now = new Date();

  return {
    id,
    mapId,
    templateId: template.id,
    nameOverride: null,
    posX,
    posY,
    rotation: 0,
    visibility: 'public',
    ownerId: userId,
    modifiedBy: userId,
    version: 1,
    metadata: normalizeTokenTemplateMetadata(template.metadata),
    createdAt: now,
    updatedAt: now,
  };
}
