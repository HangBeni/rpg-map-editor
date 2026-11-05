import { pgEnum } from 'drizzle-orm/pg-core';

export const mapKindEnum = pgEnum('map_kind', ['saved', 'play']);

export const mapRoleEnum = pgEnum('map_role', [
  'owner',
  'gm',
  'player',
  'viewer',
]);

export const noteVisibilityEnum = pgEnum('note_visibility', [
  'gm_only',
  'players',
  'custom',
]);

export const tokenVisibilityEnum = pgEnum('token_visibility', [
  'public',
  'hidden',
]);

export const assetTypeEnum = pgEnum('asset_type', [
  'image',
  'audio',
  'video',
  'model',
  'link',
  'text',
]);

export const tokenTemplateRoleEnum = pgEnum('token_template_role', [
  'owner',
  'editor',
  'viewer',
]);
