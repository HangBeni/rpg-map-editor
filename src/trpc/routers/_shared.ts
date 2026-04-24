import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';

import { hasMapAccess, isMapOwner } from '@/db/access';

export const assertMapAccess = async (mapId: string, userId: string) => {
  const canAccess = await hasMapAccess(mapId, userId);
  if (!canAccess) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: i18n.t(msg`You do not have access to this map`),
    });
  }
};

export const assertMapOwner = async (mapId: string, userId: string) => {
  const owner = await isMapOwner(mapId, userId);
  if (!owner) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: i18n.t(msg`Only map owners can perform this action`),
    });
  }
};
