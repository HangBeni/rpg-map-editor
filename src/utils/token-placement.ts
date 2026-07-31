import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';

export function createOptimisticPlacedToken({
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
}): PlacedToken {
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
    template: {
      id: template.id,
      name: template.name,
      description: template.description,
      metadata: template.metadata,
      iconAsset: template.iconAsset,
    },
  };
}
