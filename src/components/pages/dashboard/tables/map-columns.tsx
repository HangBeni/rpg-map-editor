import type { ColumnDef } from '@tanstack/react-table';

import type { MapMeta } from '@/db/schemas/map/validation';

export function useMapColumns(): ColumnDef<MapMeta>[] {
  return [
    {
      accessorKey: 'id',
      header: 'ID',
    },
    {
      accessorKey: 'name',
      header: 'Name',
    },
    {
      accessorKey: 'width',
      header: 'Width',
    },
    {
      accessorKey: 'height',
      header: 'Height',
    },
    {
      accessorKey: 'chunkSize',
      header: 'Chunk size',
    },
    {
      accessorKey: 'public',
      header: 'Visibility',
    },
    {
      accessorKey: 'updatedAt',
      header: 'Updated',
    },
  ];
}
