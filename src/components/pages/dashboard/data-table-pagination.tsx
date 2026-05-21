import { useLingui } from '@lingui/react/macro';
import type { Table } from '@tanstack/react-table';
import {
  ArrowLeftFromLine,
  ArrowRightFromLine,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
}

export function DataTablePagination<TData>({
  table,
}: DataTablePaginationProps<TData>) {
  const { t } = useLingui();
  const pageSize = table.getState().pagination.pageSize;

  return (
    <div className='flex flex-col justify-between gap-3 lg:flex-row lg:items-center lg:gap-4'>
      <div className='w-full flex-1 text-sm lg:w-auto'>
        <div className='flex w-full items-center justify-between gap-2 lg:w-auto lg:justify-normal'>
          <p className='font-medium text-sm'>{t`Rows per page`}</p>
          <Select
            value={pageSize.toString()}
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}>
            <SelectTrigger className='h-8'>
              <SelectValue placeholder={pageSize} />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 50, 100].map((pageSizeOption) => (
                <SelectItem key={pageSizeOption} value={`${pageSizeOption}`}>
                  {pageSizeOption}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className='flex w-full items-center justify-between gap-3 lg:w-auto lg:justify-normal'>
        <div className='flex shrink-0 items-center font-medium text-sm lg:justify-center'>
          {t`Page`} {table.getState().pagination.pageIndex + 1}/
          {Math.max(table.getPageCount(), 1)}
        </div>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            className='h-8 w-8 p-0'
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}>
            <span className='sr-only'>{t`Go to first page`}</span>
            <ArrowLeftFromLine className='h-4 w-4' />
          </Button>
          <Button
            variant='outline'
            className='h-8 w-8 p-0'
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}>
            <span className='sr-only'>{t`Go to previous page`}</span>
            <ChevronLeft className='h-4 w-4' />
          </Button>
          <Button
            variant='outline'
            className='h-8 w-8 p-0'
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}>
            <span className='sr-only'>{t`Go to next page`}</span>
            <ChevronRight className='h-4 w-4' />
          </Button>
          <Button
            variant='outline'
            className='h-8 w-8 p-0'
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}>
            <span className='sr-only'>{t`Go to last page`}</span>
            <ArrowRightFromLine className='h-4 w-4' />
          </Button>
        </div>
      </div>
    </div>
  );
}
