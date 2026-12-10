import { useQuery } from '@tanstack/react-query';

import { useTRPC } from '@/trpc/client';

export type InventoryPortraitContext = {
  templateId?: string;
  tokenId?: string;
  mapId?: string;
};

export function InventoryItemPortrait({
  id,
  context,
}: {
  id: string;
  context?: InventoryPortraitContext;
}) {
  const trpc = useTRPC();
  const { data } = useQuery(
    trpc.asset.getUrl.queryOptions(
      { id, ...context },
      { placeholderData: undefined }
    )
  );
  if (!data) return null;

  return (
    <img
      src={data.url}
      alt=''
      className='size-10 shrink-0 rounded-md border border-border object-cover'
    />
  );
}
