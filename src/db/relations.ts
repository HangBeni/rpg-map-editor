import { relations } from 'drizzle-orm';

import { asset } from '@/db/schemas/asset';
import { account, session, user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map';
import { mapChunk } from '@/db/schemas/map-chunk';
import { mapMember } from '@/db/schemas/map-member';
import { note } from '@/db/schemas/note';
import { tileDefinition } from '@/db/schemas/tile-definition';
import { tokenInstance } from '@/db/schemas/token-instance';
import { tokenTemplate } from '@/db/schemas/token-template';
import { tokenTemplateMember } from '@/db/schemas/token-template-member';

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  ownedMaps: many(map),
  mapMemberships: many(mapMember),
  assets: many(asset),
  tokenInstances: many(tokenInstance),
  notes: many(note),
  tokenTemplates: many(tokenTemplate),
  tokenTemplateMemberships: many(tokenTemplateMember),
  tileDefinitions: many(tileDefinition),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const mapRelations = relations(map, ({ one, many }) => ({
  owner: one(user, {
    fields: [map.ownerId],
    references: [user.id],
  }),
  members: many(mapMember),
  chunks: many(mapChunk),
  tokenInstances: many(tokenInstance),
  notes: many(note),
}));

export const mapMemberRelations = relations(mapMember, ({ one }) => ({
  map: one(map, {
    fields: [mapMember.mapId],
    references: [map.id],
  }),
  user: one(user, {
    fields: [mapMember.userId],
    references: [user.id],
  }),
}));

export const mapChunkRelations = relations(mapChunk, ({ one }) => ({
  map: one(map, {
    fields: [mapChunk.mapId],
    references: [map.id],
  }),
}));

export const assetRelations = relations(asset, ({ one, many }) => ({
  creator: one(user, {
    fields: [asset.createdBy],
    references: [user.id],
  }),
  tokenTemplates: many(tokenTemplate),
}));

export const tokenTemplateRelations = relations(
  tokenTemplate,
  ({ one, many }) => ({
    iconAsset: one(asset, {
      fields: [tokenTemplate.iconAssetId],
      references: [asset.id],
    }),
    creator: one(user, {
      fields: [tokenTemplate.createdBy],
      references: [user.id],
    }),
    members: many(tokenTemplateMember),
    tokenInstances: many(tokenInstance),
  })
);

export const tokenTemplateMemberRelations = relations(
  tokenTemplateMember,
  ({ one }) => ({
    template: one(tokenTemplate, {
      fields: [tokenTemplateMember.templateId],
      references: [tokenTemplate.id],
    }),
    user: one(user, {
      fields: [tokenTemplateMember.userId],
      references: [user.id],
    }),
  })
);

export const tileDefinitionRelations = relations(tileDefinition, ({ one }) => ({
  creator: one(user, {
    fields: [tileDefinition.createdBy],
    references: [user.id],
  }),
}));

export const tokenInstanceRelations = relations(tokenInstance, ({ one }) => ({
  map: one(map, {
    fields: [tokenInstance.mapId],
    references: [map.id],
  }),
  template: one(tokenTemplate, {
    fields: [tokenInstance.templateId],
    references: [tokenTemplate.id],
  }),
  owner: one(user, {
    fields: [tokenInstance.ownerId],
    references: [user.id],
  }),
}));

export const noteRelations = relations(note, ({ one }) => ({
  map: one(map, {
    fields: [note.mapId],
    references: [map.id],
  }),
  owner: one(user, {
    fields: [note.ownerId],
    references: [user.id],
  }),
}));
