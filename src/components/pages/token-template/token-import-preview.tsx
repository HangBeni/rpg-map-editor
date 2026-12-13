import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Package } from 'lucide-react';
import { useId, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getTokenTemplateLabel } from '@/db/schemas/token-template/metadata/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { imageFileExtensions } from '@/utils/image-upload';
import type { ImportedTokenTemplate } from '@/utils/token-import/shared';
import { tokenTypeBadgeClasses } from '@/utils/token-sheet-styles';
import { getTypeOption } from '@/utils/token-template';

const previewStatKeys = [
  'armor class',
  'hit points',
  'challenge rating',
  'speed',
  'class',
  'level',
  'item type',
  'rarity',
  'damage',
  'weight',
  'cost',
  'value',
];

export function TokenImportPreview({
  catalogId,
  catalogPortraitUrl,
  disabled,
  itemsOnly,
  inventoryPortraits,
  onChangeInventoryPortrait,
  onChangePortrait,
  portraits,
  skipped,
  templates,
}: {
  catalogId?: string;
  catalogPortraitUrl?: string | null;
  disabled: boolean;
  itemsOnly: boolean;
  inventoryPortraits: (string | null)[][];
  onChangeInventoryPortrait: (
    index: number,
    itemIndex: number,
    portrait: string | null
  ) => void;
  onChangePortrait?: (index: number, file: string | File | null) => void;
  portraits: (string | File | null)[];
  skipped: number;
  templates: ImportedTokenTemplate[];
}) {
  const { t } = useLingui();
  const [selected, setSelected] = useState(0);
  const [unavailablePortrait, setUnavailablePortrait] = useState<string>();
  const entryPickerId = useId();
  const portraitPickerId = useId();
  const titleId = useId();
  const entry = templates[selected];
  const portrait = portraits[selected];
  const localPortraitUrl = useObjectUrl(
    typeof portrait === 'string' ? undefined : (portrait ?? undefined)
  );
  const portraitUrl =
    typeof portrait === 'string' ? portrait : localPortraitUrl;
  if (!entry) return null;

  const { type, gridSize, stepCount, abilities, inventory, customGroups } =
    entry.metadata;
  const isItem = type === 'neutral';
  const Icon = isItem ? Package : getTypeOption(type).icon;
  const stats = customGroups.flatMap((group) => group.items);
  const source = stats.find(({ key }) => key === 'Source')?.value;
  const availableStats = stats.filter(({ key }) => key !== 'Source');
  const highlights = availableStats.filter(({ key }) =>
    previewStatKeys.includes(key.toLowerCase())
  );
  const previewStats = (highlights.length ? highlights : availableStats).slice(
    0,
    6
  );
  const lists = [
    { title: t`Abilities`, rows: abilities },
    { title: t`Inventory`, rows: inventory },
  ];
  const count = templates.length;

  return (
    <div className='grid min-w-0 gap-3 text-sm'>
      <div role='status' className='text-muted-foreground'>
        {itemsOnly
          ? plural(count, {
              one: '# item ready to add',
              other: '# items ready to add',
            })
          : plural(count, {
              one: '# token ready to import',
              other: '# tokens ready to import',
            })}
        {skipped > 0 && (
          <p>
            {plural(skipped, {
              one: '# entry will be skipped',
              other: '# entries will be skipped',
            })}
          </p>
        )}
      </div>
      {count > 1 && (
        <div className='grid min-w-0 gap-2'>
          <Label htmlFor={entryPickerId}>{t`Preview entry`}</Label>
          <select
            id={entryPickerId}
            value={selected}
            disabled={disabled}
            onChange={(event) => setSelected(Number(event.currentTarget.value))}
            className='h-9 w-full min-w-0 truncate rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'>
            {templates.map((template, index) => (
              <option key={index} value={index}>
                {index + 1}. {template.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <article
        aria-labelledby={titleId}
        className='grid min-w-0 gap-3 rounded-lg border bg-card p-4 text-card-foreground'>
        <div className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3'>
          <span
            data-token-type={type}
            className={`grid place-items-center overflow-hidden rounded-md border ${portraitUrl ? 'size-20 sm:size-28' : 'size-12'} ${tokenTypeBadgeClasses}`}>
            {portraitUrl && unavailablePortrait !== portraitUrl ? (
              <img
                src={portraitUrl}
                alt=''
                crossOrigin={
                  portraitUrl.startsWith('https://') ? 'anonymous' : undefined
                }
                referrerPolicy='no-referrer'
                className='size-full object-cover'
                onError={() => setUnavailablePortrait(portraitUrl)}
              />
            ) : (
              <Icon className='size-5' aria-hidden='true' />
            )}
          </span>
          <div className='grid min-w-0 gap-1'>
            <h3
              id={titleId}
              className='text-lg leading-tight font-semibold wrap-anywhere'>
              {entry.name}
            </h3>
            <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
              <Badge variant='outline'>
                {isItem ? t`Item` : getTokenTemplateLabel(type)}
              </Badge>
              {isItem && (itemsOnly || entry.itemQuantity !== undefined) && (
                <span>
                  {t`Quantity`} {entry.itemQuantity ?? 1}
                </span>
              )}
              {!isItem && <span>{t`${gridSize} × ${gridSize} cells`}</span>}
              {stepCount !== undefined && stepCount !== null && (
                <span>
                  {entry.metadata.movementUnit === 'ft'
                    ? t`${stepCount} ft.`
                    : plural(stepCount, { one: '# step', other: '# steps' })}
                </span>
              )}
              {source && <span className='wrap-anywhere'>{source}</span>}
            </div>
            {catalogId && (
              <p className='text-xs wrap-anywhere text-muted-foreground'>
                {t`Catalog ID`} <code>{catalogId}</code>
              </p>
            )}
            {portrait && portrait === catalogPortraitUrl && (
              <p className='text-xs text-muted-foreground'>{t`Portrait from the 5e SRD API`}</p>
            )}
          </div>
        </div>
        {onChangePortrait && (
          <div className='grid min-w-0 gap-2'>
            <Label htmlFor={portraitPickerId}>{t`Icon image`}</Label>
            <div className='flex min-w-0 flex-wrap items-center gap-2'>
              <Input
                id={portraitPickerId}
                type='file'
                className='min-w-0 flex-1'
                accept={imageFileExtensions.join(',')}
                disabled={disabled}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) onChangePortrait(selected, file);
                  event.currentTarget.value = '';
                }}
              />
              {portrait && (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={disabled}
                  onClick={() => onChangePortrait(selected, null)}>
                  {t`Remove portrait`}
                </Button>
              )}
              {entry.linkedPortraitUrl &&
                portrait !== entry.linkedPortraitUrl && (
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    disabled={disabled}
                    onClick={() =>
                      onChangePortrait(
                        selected,
                        entry.linkedPortraitUrl ?? null
                      )
                    }>
                    {t`Use linked portrait`}
                  </Button>
                )}
            </div>
          </div>
        )}
        {previewStats.length > 0 && (
          <dl className='grid min-w-0 grid-cols-2 gap-3 rounded-md bg-muted/60 p-3 sm:grid-cols-3'>
            {previewStats.map(({ id, key, value }) => (
              <div key={id} className='min-w-0'>
                <dt className='text-xs wrap-anywhere text-muted-foreground'>
                  {key}
                </dt>
                <dd
                  className='line-clamp-3 font-medium wrap-anywhere'
                  title={value}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {entry.description && (
          <p
            className='max-h-44 overflow-y-auto wrap-anywhere whitespace-pre-wrap text-muted-foreground'
            tabIndex={0}>
            {entry.description}
          </p>
        )}
        {lists.map(
          ({ title, rows }) =>
            rows.length > 0 && (
              <details className='border-t border-border pt-2' key={title}>
                <summary className='cursor-pointer rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring'>
                  {title}{' '}
                  <span className='text-xs text-muted-foreground'>
                    ({rows.length})
                  </span>
                </summary>
                <ul className='grid max-h-36 list-disc gap-1 overflow-y-auto pt-2 pl-5 text-muted-foreground'>
                  {rows.map((row, itemIndex) => {
                    const isInventoryItem = 'quantity' in row;
                    const itemPortrait = isInventoryItem
                      ? inventoryPortraits[selected]?.[itemIndex]
                      : undefined;
                    const linkedPortrait = isInventoryItem
                      ? entry.inventoryPortraits?.[itemIndex]?.linkedPortraitUrl
                      : undefined;
                    return (
                      <li key={row.id} className='wrap-anywhere'>
                        <div className='flex flex-wrap items-center gap-2'>
                          {itemPortrait && (
                            <img
                              key={itemPortrait}
                              src={itemPortrait}
                              alt=''
                              crossOrigin={
                                itemPortrait.startsWith('https://')
                                  ? 'anonymous'
                                  : undefined
                              }
                              referrerPolicy='no-referrer'
                              className='size-8 shrink-0 rounded object-cover'
                              onError={(event) => {
                                event.currentTarget.hidden = true;
                              }}
                            />
                          )}
                          <span>
                            {row.name}
                            {isInventoryItem && ` ×${row.quantity}`}
                          </span>
                          {itemPortrait && (
                            <Button
                              type='button'
                              variant='ghost'
                              size='sm'
                              disabled={disabled}
                              onClick={() =>
                                onChangeInventoryPortrait(
                                  selected,
                                  itemIndex,
                                  null
                                )
                              }>
                              {t`Remove portrait`}
                            </Button>
                          )}
                          {linkedPortrait &&
                            itemPortrait !== linkedPortrait && (
                              <Button
                                type='button'
                                variant='ghost'
                                size='sm'
                                disabled={disabled}
                                onClick={() =>
                                  onChangeInventoryPortrait(
                                    selected,
                                    itemIndex,
                                    linkedPortrait
                                  )
                                }>
                                {t`Use linked portrait`}
                              </Button>
                            )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )
        )}
      </article>
    </div>
  );
}
