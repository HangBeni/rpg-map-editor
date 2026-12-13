import { useLingui } from '@lingui/react/macro';
import { deepEqual, Link } from '@tanstack/react-router';
import type { inferRouterOutputs } from '@trpc/server';
import { Box, Trash2 } from 'lucide-react';
import { memo } from 'react';

import { BuildPieceIllustration } from '@/components/pages/map/bom/build-piece-illustration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AppRouter } from '@/trpc/routers';
import { formatNumber, getShapeLabel } from '@/utils/bill-of-materials';

export type BomSearchResult =
  inferRouterOutputs<AppRouter>['billOfMaterials']['search']['data'][number];
export const BomCard = memo(
  function BomCard({
    map,
    onDelete,
  }: {
    map: BomSearchResult;
    onDelete: (id: string) => void;
  }) {
    const { i18n, t } = useLingui();
    const sorted = [...map.lines].sort(
      (a, b) => Number(!!b.matches.length) - Number(!!a.matches.length)
    );
    return (
      <div role='article' className='relative min-w-0'>
        <Link
          to='/map/$id'
          params={{ id: map.id }}
          aria-label={t`Open map` + ': ' + map.name}
          className='pxl-frame group block min-w-0 space-y-3 p-4 transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring'>
          <div className='flex items-start justify-between gap-2'>
            <h3 className='min-w-0 text-base font-semibold break-words'>
              {map.name}
            </h3>
            <Badge
              variant='outline'
              className={map.isOwner ? 'mr-10 shrink-0' : 'shrink-0'}>
              {map.isOwner ? t`Owned` : map.public ? t`Public` : t`Shared`}
            </Badge>
          </div>
          {map.score !== null && (
            <div className='space-y-1.5 border-b pb-3'>
              <Badge
                variant='secondary'
                className='font-semibold tabular-nums'>{t`${formatNumber(map.score, i18n)}% compatible`}</Badge>
            </div>
          )}
          {!sorted.length && !map.models.length && (
            <p className='text-sm text-muted-foreground'>
              {map.hasPlan ? t`No included building blocks` : t`No saved BOM`}
            </p>
          )}
          <ul className='space-y-2'>
            {sorted.map((line) => (
              <BomLine key={line.code} line={line} scale={map.scale} />
            ))}
            {!!map.models.length && (
              <li className='text-xs font-semibold text-muted-foreground'>{t`Models`}</li>
            )}
            {map.models.map((model) => (
              <li
                key={model.code}
                className='flex min-w-0 items-center gap-3 rounded-md border border-transparent bg-muted/40 p-2 text-sm'>
                <Box
                  aria-hidden
                  className='h-10 w-16 shrink-0 text-violet-500'
                />
                <div className='min-w-0 space-y-1'>
                  <p className='font-semibold break-words'>
                    {model.quantity} × {model.name}
                  </p>
                  <p className='text-xs text-muted-foreground'>
                    {model.code} ·{' '}
                    {formatNumber(model.width * (map.scale ?? 1), i18n)} ×{' '}
                    {formatNumber(model.length * (map.scale ?? 1), i18n)}{' '}
                    {map.scale === null ? t`cells` : 'mm'}
                    {model.scale !== 1 &&
                      ` · ${t`Scale`} ×${formatNumber(model.scale, i18n)}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Link>
        {map.isOwner && (
          <Button
            type='button'
            size='icon'
            className='absolute top-3 right-3 size-8'
            variant='ghost'
            aria-label={t`Delete map`}
            onClick={() => onDelete(map.id)}>
            <Trash2 className='size-4 text-destructive' />
          </Button>
        )}
      </div>
    );
  },
  (previous, next) =>
    previous.onDelete === next.onDelete && deepEqual(previous.map, next.map)
);

const BomLine = memo(
  function BomLine({
    line,
    scale,
  }: {
    line: BomSearchResult['lines'][number];
    scale: BomSearchResult['scale'];
  }) {
    const { i18n, t } = useLingui();
    const active = !!line.matches.length;
    const difference = line.available - line.quantity;
    const factor = scale ?? 1;
    return (
      <li
        className={`flex min-w-0 items-center gap-3 rounded-md border p-2 text-sm ${active ? 'border-primary/35 bg-primary/5' : 'border-transparent bg-muted/40'}`}>
        <BuildPieceIllustration
          region={line.region}
          scale={scale}
          label={getShapeLabel(line.shape, i18n)}
        />
        <div className='min-w-0 space-y-1'>
          <p className='font-semibold'>
            {line.quantity} × {getShapeLabel(line.shape, i18n)}
          </p>
          <p className='text-xs text-muted-foreground'>
            {formatNumber(line.width * factor, i18n)} ×{' '}
            {formatNumber(line.length * factor, i18n)}{' '}
            {scale === null ? t`cells` : 'mm'}
            {line.height !== null &&
              ` · ${formatNumber(line.height, i18n)} mm (${t`Height`})`}
          </p>
          {line.matches.map(({ input, overlap }) =>
            overlap === null ? null : (
              <p key={input} className='text-xs text-muted-foreground'>
                #{input + 1} ·{' '}
                {t`Shape overlap: ${formatNumber(overlap * 100, i18n)}%`}
              </p>
            )
          )}
          {active && (
            <p className='text-xs font-medium tabular-nums'>
              {line.available} / {line.quantity} ·{' '}
              {difference === 0
                ? t`Exactly enough`
                : difference > 0
                  ? t`${difference} extra`
                  : t`${-difference} short`}
            </p>
          )}
        </div>
      </li>
    );
  },
  (previous, next) =>
    previous.scale === next.scale && deepEqual(previous.line, next.line)
);
