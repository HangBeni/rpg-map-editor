import { eq } from 'drizzle-orm';

import { asset, tokenInstance, tokenTemplate } from '@/db/schema';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';

type AssetRow = typeof asset.$inferSelect;
type TokenInstanceRow = typeof tokenInstance.$inferSelect;
type TokenTemplateRow = typeof tokenTemplate.$inferSelect;

export const placedTokenRowSelection = {
  id: tokenInstance.id,
  mapId: tokenInstance.mapId,
  templateId: tokenInstance.templateId,
  nameOverride: tokenInstance.nameOverride,
  posX: tokenInstance.posX,
  posY: tokenInstance.posY,
  rotation: tokenInstance.rotation,
  visibility: tokenInstance.visibility,
  ownerId: tokenInstance.ownerId,
  modifiedBy: tokenInstance.modifiedBy,
  version: tokenInstance.version,
  metadata: tokenInstance.metadata,
  createdAt: tokenInstance.createdAt,
  updatedAt: tokenInstance.updatedAt,
  templateName: tokenTemplate.name,
  templateDescription: tokenTemplate.description,
  templateMetadata: tokenTemplate.metadata,
  iconAssetId: asset.id,
  iconAssetType: asset.type,
  iconAssetUrl: asset.url,
  iconAssetMimeType: asset.mimeType,
  iconAssetCreatedBy: asset.createdBy,
  iconAssetCreatedAt: asset.createdAt,
  iconAssetUpdatedAt: asset.updatedAt,
};

type PlacedTokenRow = Pick<
  TokenInstanceRow,
  | 'id'
  | 'mapId'
  | 'templateId'
  | 'nameOverride'
  | 'posX'
  | 'posY'
  | 'rotation'
  | 'visibility'
  | 'ownerId'
  | 'modifiedBy'
  | 'version'
  | 'metadata'
  | 'createdAt'
  | 'updatedAt'
> & {
  templateName: TokenTemplateRow['name'];
  templateDescription: TokenTemplateRow['description'];
  templateMetadata: TokenTemplateRow['metadata'];
  iconAssetId: AssetRow['id'] | null;
  iconAssetType: AssetRow['type'] | null;
  iconAssetUrl: AssetRow['url'] | null;
  iconAssetMimeType: AssetRow['mimeType'] | null;
  iconAssetCreatedBy: AssetRow['createdBy'] | null;
  iconAssetCreatedAt: AssetRow['createdAt'] | null;
  iconAssetUpdatedAt: AssetRow['updatedAt'] | null;
};

export const tokenTemplateJoin = eq(tokenInstance.templateId, tokenTemplate.id);
export const tokenAssetJoin = eq(tokenTemplate.iconAssetId, asset.id);

function toIconAsset(
  row: PlacedTokenRow
): PlacedToken['template']['iconAsset'] {
  if (
    !row.iconAssetId ||
    !row.iconAssetType ||
    !row.iconAssetUrl ||
    !row.iconAssetCreatedAt ||
    !row.iconAssetUpdatedAt
  ) {
    return null;
  }

  return {
    id: row.iconAssetId,
    type: row.iconAssetType,
    url: row.iconAssetUrl,
    mimeType: row.iconAssetMimeType,
    createdBy: row.iconAssetCreatedBy,
    createdAt: row.iconAssetCreatedAt,
    updatedAt: row.iconAssetUpdatedAt,
  };
}

export function toPlacedToken(row: PlacedTokenRow): PlacedToken {
  return {
    id: row.id,
    mapId: row.mapId,
    templateId: row.templateId,
    nameOverride: row.nameOverride,
    posX: row.posX,
    posY: row.posY,
    rotation: row.rotation,
    visibility: row.visibility,
    ownerId: row.ownerId,
    modifiedBy: row.modifiedBy,
    version: row.version,
    metadata: row.metadata,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    template: {
      id: row.templateId,
      name: row.templateName,
      description: row.templateDescription,
      metadata: row.templateMetadata,
      iconAsset: toIconAsset(row),
    },
  };
}
