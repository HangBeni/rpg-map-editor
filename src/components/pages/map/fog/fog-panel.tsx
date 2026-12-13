import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import {
  Check,
  CloudFog,
  Eraser,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MAX_FOG_TILES } from '@/db/schemas/map-fog-group/validation';
import { cn } from '@/utils';
import type { EditorTool } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { getFogGroupCenter } from '@/utils/map-fog';

import type { useMapFog } from './use-map-fog';

const ACTION_CLASS = 'relative size-8 p-0 pointer-coarse:size-11';

export function FogPanel({
  fog,
  tool,
  setTool,
  onFocus,
}: {
  fog: ReturnType<typeof useMapFog>;
  tool: EditorTool;
  setTool: (tool: EditorTool) => void;
  onFocus: (point: DragPoint) => void;
}) {
  const { t } = useLingui();
  const form = fog.form;
  const name = useSelector(form.store, (state) => state.values.name);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fog.open || fog.draft) return;
    bodyRef.current
      ?.querySelector('[data-fog-selected="true"]')
      ?.scrollIntoView({
        block: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      });
  }, [fog.open, fog.draft, fog.selectedGroupId, fog.groups]);
  if (!fog.open || !fog.canManage) return null;
  const count = fog.draft?.tiles.size ?? 0;
  return (
    <Card
      data-token-drag-cancel-zone='true'
      aria-label={t`Fog of war`}
      className='editor-fog absolute top-28 right-3 z-40 max-h-[calc(100svh-15rem)] w-72 max-w-[calc(100vw-1.5rem)] gap-2 overflow-hidden rounded-lg py-2 shadow-lg [&_button]:active:opacity-80 [&_button]:disabled:cursor-not-allowed'>
      <div className='flex shrink-0 items-center gap-2 border-b px-3 py-2'>
        <CloudFog className='size-4 text-muted-foreground' />
        <h2 className='min-w-0 flex-1 text-sm font-semibold'>{t`Fog of war`}</h2>
        {!fog.draft && (
          <Button
            variant='secondary'
            size='icon'
            className={cn(ACTION_CLASS, 'rounded-full')}
            aria-label={t`New group`}
            title={t`New group`}
            disabled={fog.pending}
            onClick={() => fog.edit()}>
            <Plus />
          </Button>
        )}
        <Button
          variant='ghost'
          size='icon'
          className={ACTION_CLASS}
          aria-label={t`Close fog controls`}
          title={t`Close fog controls`}
          disabled={fog.pending}
          onClick={fog.toggle}>
          <X />
        </Button>
      </div>
      <div ref={bodyRef} className='min-h-0 overflow-y-auto p-2'>
        {fog.draft ? (
          <form.Form
            form={form}
            className='space-y-2'
            submitDisabled={fog.pending || !count}>
            <form.AppField name='name'>
              {({ TextField }) => (
                <TextField
                  autoFocus
                  label={t`Group name`}
                  className='h-8 pointer-coarse:h-11'
                  maxLength={100}
                  disabled={fog.pending}
                />
              )}
            </form.AppField>
            <div className='flex items-center gap-1.5'>
              <div
                className='flex rounded-md border p-0.5'
                role='toolbar'
                aria-label={t`Fog cells`}>
                <Button
                  type='button'
                  size='icon'
                  variant={tool === 'fog-add' ? 'secondary' : 'ghost'}
                  className={ACTION_CLASS}
                  aria-label={t`Add cells`}
                  title={t`Add cells`}
                  aria-pressed={tool === 'fog-add'}
                  disabled={fog.pending}
                  onClick={() => setTool('fog-add')}>
                  <Plus />
                </Button>
                <Button
                  type='button'
                  size='icon'
                  variant={tool === 'fog-remove' ? 'secondary' : 'ghost'}
                  className={ACTION_CLASS}
                  aria-label={t`Remove cells`}
                  title={t`Remove cells`}
                  aria-pressed={tool === 'fog-remove'}
                  disabled={fog.pending}
                  onClick={() => setTool('fog-remove')}>
                  <Eraser />
                </Button>
              </div>
              <span
                className='min-w-0 flex-1 text-xs text-muted-foreground tabular-nums'
                title={t`Limit: ${MAX_FOG_TILES}`}>{t`${count} cells`}</span>
              <form.SubmitButton
                size='icon'
                className={ACTION_CLASS}
                aria-label={t`Save group`}
                title={t`Save group`}
                loading={fog.pending}
                disabled={fog.pending || !name.trim() || !count}>
                <Check />
              </form.SubmitButton>
              <Button
                type='button'
                size='icon'
                variant='ghost'
                className={ACTION_CLASS}
                aria-label={t`Cancel`}
                title={t`Cancel`}
                disabled={fog.pending}
                onClick={fog.cancel}>
                <X />
              </Button>
            </div>
            <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
              {tool === 'fog-remove' ? (
                <Eraser className='size-3 shrink-0' />
              ) : (
                <Plus className='size-3 shrink-0' />
              )}
              {tool === 'fog-remove'
                ? t`Remove cells · click or drag`
                : tool === 'fog-add'
                  ? t`Add cells · click or drag`
                  : t`Choose Add or Remove to paint`}
            </p>
          </form.Form>
        ) : (
          <>
            {!fog.groups.length && (
              <p className='p-1 text-xs text-muted-foreground'>{t`No fog groups yet. Add one to cover part of this map.`}</p>
            )}
            <ul
              className='space-y-0.5'
              onPointerLeave={() => fog.hoverGroup(null)}>
              {fog.groups.map((group) => (
                <li
                  key={group.id}
                  data-fog-selected={fog.selectedGroupId === group.id}
                  onPointerEnter={() => fog.hoverGroup(group.id)}
                  onFocusCapture={() => fog.hoverGroup(group.id)}
                  onBlurCapture={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget))
                      fog.hoverGroup(null);
                  }}
                  className={cn(
                    'flex items-center gap-0.5 rounded-md border border-transparent px-1',
                    fog.selectedGroupId === group.id &&
                      'border-border bg-muted',
                    fog.hoveredGroupId === group.id &&
                      'border-(--color-map-fog-draft) bg-accent'
                  )}>
                  <button
                    type='button'
                    aria-pressed={fog.selectedGroupId === group.id}
                    disabled={fog.pending}
                    onClick={(event) => {
                      fog.inspect(group.id);

                      if (event.detail === 0 || event.detail >= 2) {
                        const center = getFogGroupCenter(group.tiles);
                        if (center) onFocus(center);
                      }
                    }}
                    className='flex min-h-9 min-w-0 flex-1 flex-col justify-center rounded-sm px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11'>
                    <span className='flex min-w-0 items-center gap-1'>
                      {fog.selectedGroupId === group.id && (
                        <Check className='size-3 shrink-0 text-muted-foreground' />
                      )}
                      <span
                        className={cn(
                          'truncate text-xs font-medium',
                          group.revealed && 'text-muted-foreground'
                        )}>
                        {group.name}
                      </span>
                    </span>
                    <span className='text-[10px] text-muted-foreground'>
                      {group.revealed ? t`Revealed` : t`Hidden`} ·{' '}
                      {t`${group.tiles.length} cells`}
                    </span>
                  </button>
                  <Button
                    size='icon'
                    variant='ghost'
                    className={ACTION_CLASS}
                    aria-label={
                      group.revealed
                        ? t`Hide ${group.name}`
                        : t`Reveal ${group.name}`
                    }
                    title={group.revealed ? t`Hide` : t`Reveal`}
                    disabled={fog.pending}
                    onClick={() => fog.reveal(group)}>
                    {group.revealed ? <EyeOff /> : <Eye />}
                  </Button>
                  <Button
                    size='icon'
                    variant='ghost'
                    className={ACTION_CLASS}
                    aria-label={t`Edit ${group.name}`}
                    title={t`Edit`}
                    disabled={fog.pending}
                    onClick={() => fog.edit(group)}>
                    <Pencil />
                  </Button>
                  <Button
                    size='icon'
                    variant='ghost'
                    className={ACTION_CLASS}
                    aria-label={t`Delete ${group.name}`}
                    title={t`Delete`}
                    disabled={fog.pending}
                    onClick={() => fog.remove(group)}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            {fog.groups.length > 0 && (
              <p className='mt-2 px-1 text-[10px] text-muted-foreground'>{t`Double-click a region to select its group.`}</p>
            )}
          </>
        )}
        {fog.error && (
          <p role='alert' className='mt-2 text-xs text-destructive'>
            {fog.error}
          </p>
        )}
        {(fog.pending || !!fog.status) && (
          <p
            role='status'
            aria-live='polite'
            className='mt-2 text-xs text-muted-foreground'>
            {fog.pending ? t`Updating fog…` : fog.status}
          </p>
        )}
      </div>
    </Card>
  );
}
