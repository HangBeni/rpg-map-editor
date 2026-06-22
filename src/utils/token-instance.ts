import type { PlacedToken } from '@/db/schemas/token-instance/validation';

export function getPlacedTokenName(token: PlacedToken) {
  return token.nameOverride ?? token.template.name;
}

export function getPlacedTokenType(token: PlacedToken) {
  return token.template.metadata.type;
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
