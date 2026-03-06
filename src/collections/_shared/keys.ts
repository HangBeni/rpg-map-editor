export const mapChunkKey = ({
  mapId,
  chunkX,
  chunkY,
  layer,
}: {
  mapId: string;
  chunkX: number;
  chunkY: number;
  layer: string;
}) => `${mapId}:${chunkX}:${chunkY}:${layer}`;

export const mapFogChunkKey = ({
  mapId,
  chunkX,
  chunkY,
}: {
  mapId: string;
  chunkX: number;
  chunkY: number;
}) => `${mapId}:${chunkX}:${chunkY}`;

export const tokenInstanceKey = ({ id }: { id: string }) => id;

export const mapMemberKey = ({
  mapId,
  userId,
}: {
  mapId: string;
  userId: string;
}) => `${mapId}:${userId}`;
