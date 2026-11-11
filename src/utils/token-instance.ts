import type { MapRole, TokenVisibility } from '@/db/schemas/enums/validation';
import type {
  PlacedToken,
  TokenInstance,
} from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { MAX_TOKEN_GRID_SIZE } from '@/utils/map-grid';

const readableTokenVisibilities = {
  owner: ['public', 'hidden'],
  gm: ['public', 'hidden'],
  player: ['public'],
  viewer: ['public'],
} as const satisfies Record<MapRole, readonly TokenVisibility[]>;

export function getReadableTokenVisibilities(
  role: MapRole
): readonly TokenVisibility[] {
  return readableTokenVisibilities[role];
}

export function canActOnToken(
  kind: 'saved' | 'play' | undefined,
  role: MapRole | undefined,
  token: Pick<TokenInstance, 'ownerId' | 'visibility'>,
  userId: string | undefined,
  action: 'edit' | 'delete' = 'edit'
) {
  if (role === 'owner' || role === 'gm') return true;
  if (role !== 'player') return false;
  if (kind === 'play')
    return token.ownerId === userId && token.visibility !== 'hidden';
  return action !== 'delete' && token.visibility === 'public';
}

export function materializePlacedToken(
  token: TokenInstance,
  template: TokenTemplateWithAsset | undefined
): PlacedToken {
  return {
    ...token,
    template: template
      ? {
          id: template.id,
          name: template.name,
          description: template.description,
          metadata: template.metadata,
          iconAsset:
            token.metadata.iconAssetId === undefined
              ? template.iconAsset
              : token.metadata.iconAssetId === null
                ? null
                : (token.iconAsset ?? null),
        }
      : {
          id: token.templateId,
          name: 'Loading token…',
          description: null,
          metadata: normalizeTokenTemplateMetadata({}),
          iconAsset: token.iconAsset ?? null,
        },
  };
}

export function getPlacedTokenName(token: PlacedToken) {
  return token.nameOverride ?? token.template.name;
}

export function getPlacedTokenType(token: PlacedToken) {
  return normalizeTokenTemplateMetadata(token.metadata).type;
}

export function getTokenGridSize(metadata: Record<string, unknown>) {
  const size = metadata.gridSize;
  return typeof size === 'number' &&
    Number.isInteger(size) &&
    size >= 1 &&
    size <= MAX_TOKEN_GRID_SIZE
    ? size
    : 1;
}

export function getTokensByPosition(tokens: PlacedToken[]) {
  const tokensByPosition = new Map<string, PlacedToken[]>();

  for (const token of tokens) {
    const key = `${token.posX}:${token.posY}`;
    const positionTokens = tokensByPosition.get(key);
    if (positionTokens) {
      positionTokens.push(token);
    } else {
      tokensByPosition.set(key, [token]);
    }
  }

  return tokensByPosition;
}
