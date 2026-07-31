import type { MapRole, TokenVisibility } from '@/db/schemas/enums/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';

const readableTokenVisibilities = {
  owner: ['public', 'gm_only', 'hidden'],
  gm: ['public', 'gm_only'],
  player: ['public'],
  viewer: ['public'],
} as const satisfies Record<MapRole, readonly TokenVisibility[]>;

export function getReadableTokenVisibilities(
  role: MapRole
): readonly TokenVisibility[] {
  return readableTokenVisibilities[role];
}

export function getPlacedTokenName(token: PlacedToken) {
  return token.nameOverride ?? token.template.name;
}

export function getPlacedTokenType(token: PlacedToken) {
  return normalizeTokenTemplateMetadata(token.metadata).type;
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
