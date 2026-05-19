import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';

import { DataTablePagination } from '../data-table-pagination';
import { useMapColumns } from './map-columns';
import { MapTable } from './map-table';

export default function MapGrid() {
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });

  const {
    data: maps,
    error,
    isFetching,
    isLoading,
  } = useQuery(trpc.map.list.queryOptions());
  const columns = useMapColumns();
  const table = useReactTable({
    data: maps || [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <div className='grid gap-4'>
      <MapTable
        error={error?.message}
        isFetching={isFetching}
        isLoading={isLoading}
        table={table}
      />
      <DataTablePagination table={table} />
    </div>
  );
}
