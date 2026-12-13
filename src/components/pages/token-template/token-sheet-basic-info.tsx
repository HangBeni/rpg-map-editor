import { useLingui } from '@lingui/react/macro';
import { ChevronDown, Crop, FolderOpen, Globe2, Images } from 'lucide-react';
import { useId, useState } from 'react';

import { AssetPickerDialog } from '@/components/asset-picker-dialog';
import { FileField } from '@/components/fields/file-field';
import type { TokenMetadataFormApi } from '@/components/pages/token-template/metadata-section-tabs';
import { PortraitDialog } from '@/components/pages/token-template/portrait-dialog';
import { TypeSelect } from '@/components/pages/token-template/type-select';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { getMovementLabel } from '@/db/schemas/token-template/metadata/validation';
import { cn } from '@/utils';
import { imageFileExtensions } from '@/utils/image-upload';
import { MAX_TOKEN_GRID_SIZE } from '@/utils/map-grid';
import {
  tokenTypeBadgeClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

type TokenTemplateFormApi = TokenMetadataFormApi;

export function BasicInfoSection({
  assetPreview,
  form,
  onCrop,
  onUpload,
  uploading,
}: {
  assetPreview: string | null;
  form: TokenTemplateFormApi;
  onCrop?: () => void;
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
}) {
  const { t } = useLingui();
  const [showSize, setShowSize] = useState(false);
  const sizeId = useId();
  const [portraitOpen, setPortraitOpen] = useState(false);
  return (
    <form.Subscribe
      selector={(state) => ({
        type: state.values.metadata.type,
        movementLabel: getMovementLabel(state.values.metadata.movementUnit),
        iconPreset: state.values.metadata.iconPreset,
        size: state.values.metadata.gridSize,
      })}>
      {({ type: tokenType, iconPreset, movementLabel, size }) => (
        <>
          <section
            className='sheet-identity grid min-w-0 grid-cols-[minmax(0,1fr)] overflow-hidden rounded-folio-panel bg-folio-paper text-folio-ink @min-[44rem]:grid-cols-[15rem_minmax(0,1fr)] @min-[58rem]:grid-cols-[17rem_minmax(0,1fr)]'
            aria-label={t`Identity`}>
            <div className='sheet-portrait'>
              <IconPresetField
                assetPreview={assetPreview}
                form={form}
                onCrop={onCrop}
                onUpload={onUpload}
                onZoom={() => setPortraitOpen(true)}
                uploading={uploading}
                tokenType={tokenType}
              />
            </div>
            <div className='grid min-w-0 content-start gap-3 p-4 @min-[58rem]:gap-4 @min-[58rem]:p-6'>
              <div className='grid min-w-0 gap-3 @min-[58rem]:grid-cols-[minmax(0,1fr)_12rem] @min-[58rem]:items-center'>
                <form.AppField name='name'>
                  {({ TextField }) => (
                    <TextField
                      aria-label={t`Name`}
                      label={t`Name`}
                      placeholder={t`New Template`}
                      className='sheet-name'
                    />
                  )}
                </form.AppField>
                <PublicField form={form} tokenType={tokenType} />
              </div>
              <div className='grid min-w-0 grid-cols-2 items-end gap-3 @min-[25rem]:grid-cols-[1.25fr_1fr_1fr]'>
                <div className='col-span-2 grid min-w-0 content-start gap-2 @min-[25rem]:col-span-1'>
                  <Label>{t`Type`}</Label>
                  <form.AppField name='metadata.type'>
                    {(field) => (
                      <TypeSelect
                        type={field.state.value}
                        onChange={field.handleChange}
                      />
                    )}
                  </form.AppField>
                </div>
                <form.AppField name='metadata.stepCount'>
                  {({ NumberField }) => (
                    <NumberField
                      aria-label={movementLabel}
                      label={movementLabel}
                      placeholder='—'
                      optional
                    />
                  )}
                </form.AppField>
                <div className='grid min-w-0 gap-2'>
                  <Label htmlFor={sizeId}>{t`Grid size`}</Label>
                  <Button
                    type='button'
                    id={sizeId}
                    variant='ghost'
                    aria-expanded={showSize}
                    aria-controls={sizeId + '-panel'}
                    onClick={() => setShowSize(!showSize)}
                    className='h-10 justify-between gap-1 px-2 tabular-nums [&>div]:w-full [&>div]:justify-between'>
                    <span className='flex items-center gap-2'>
                      <SizeGlyph n={Math.min(size, 4)} />
                      {size} × {size}
                    </span>
                    <ChevronDown
                      className={cn('size-4', showSize && 'rotate-180')}
                    />
                  </Button>
                </div>
              </div>
              <form.AppField name='description'>
                {({ TextareaField }) => (
                  <TextareaField
                    aria-label={t`Description`}
                    label={t`Description`}
                    className='min-h-16'
                    optional
                    placeholder={t`Appearance, role, and background…`}
                  />
                )}
              </form.AppField>
            </div>
            <div
              id={sizeId + '-panel'}
              hidden={!showSize}
              className='@container col-span-full border-t border-border bg-folio-soft p-4'>
              <TokenSizeField
                form={form}
                assetPreview={assetPreview}
                className='mx-auto max-w-xl'
              />
            </div>
          </section>
          <PortraitDialog
            open={portraitOpen}
            onOpenChange={setPortraitOpen}
            assetPreview={assetPreview}
            iconPreset={iconPreset}
          />
        </>
      )}
    </form.Subscribe>
  );
}
const QUICK_SIZES = [1, 2, 3, 4] as const;

function SizeGlyph({ n }: { n: number }) {
  return (
    <span
      aria-hidden='true'
      className='grid shrink-0 gap-px'
      style={{ gridTemplateColumns: `repeat(${n}, 4px)` }}>
      {Array.from({ length: n * n }, (_, i) => (
        <span key={i} className='size-1 rounded-[1px] bg-current' />
      ))}
    </span>
  );
}

export function TokenSizeField({
  form,
  assetPreview,
  className,
}: {
  form: TokenTemplateFormApi;
  assetPreview: string | null;
  className?: string;
}) {
  const { t } = useLingui();
  return (
    <form.AppField name='metadata.gridSize'>
      {(field) => {
        const size = field.state.value;
        // Both samples share a cell scale, even at the maximum 10x10 size.
        const cellSize = 192 / (size + 2);
        return (
          <div className={cn('grid gap-3 @sm:grid-cols-2', className)}>
            <div
              role='group'
              aria-label={t`Footprint on the grid`}
              data-footprint-picker='true'
              className='grid grid-cols-2 gap-2'>
              {QUICK_SIZES.map((n) => (
                <Button
                  key={n}
                  type='button'
                  size='sm'
                  variant='ghost'
                  aria-pressed={size === n}
                  onClick={() => field.setValue(n)}
                  className={cn(
                    'h-9 w-full justify-start gap-2.5 px-3',
                    size === n && 'bg-(--folio-accent)/15 text-(--folio-accent)'
                  )}>
                  <span className='flex w-5 shrink-0 items-center justify-center'>
                    <SizeGlyph n={n} />
                  </span>
                  <span className='text-xs'>
                    {n} × {n}
                  </span>
                </Button>
              ))}
            </div>
            <form.Subscribe
              selector={(state) => state.values.metadata.iconPreset}>
              {(iconPreset) => (
                <div className='flex h-full flex-col justify-center gap-2 rounded-md @sm:row-span-2'>
                  <div
                    className='flex items-end justify-center'
                    style={{ gap: cellSize }}>
                    {[size, 1].map((sampleSize, index) => (
                      <div
                        key={index}
                        className='grid justify-items-center gap-2'>
                        <div
                          className='relative border border-border'
                          style={{
                            width: cellSize * sampleSize,
                            height: cellSize * sampleSize,
                            backgroundImage:
                              'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
                            backgroundSize: `${cellSize}px ${cellSize}px`,
                          }}>
                          <div
                            className='absolute flex items-center justify-center overflow-hidden rounded-full border border-primary bg-primary/10'
                            style={{
                              inset: cellSize * 0.1,
                              fontSize: cellSize * sampleSize * 0.3,
                            }}>
                            {assetPreview ? (
                              <img
                                src={assetPreview}
                                alt=''
                                className='size-full object-contain'
                              />
                            ) : (
                              (iconPresets.find(
                                (preset) => preset.id === iconPreset
                              )?.value ?? '?')
                            )}
                          </div>
                        </div>
                        <span className='text-[10px] whitespace-nowrap text-muted-foreground'>
                          {sampleSize} × {sampleSize}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className='text-center text-xs text-muted-foreground'>{t`Compared with a 1 × 1 token`}</p>
                </div>
              )}
            </form.Subscribe>
            <field.QuantityStepperField min={1} max={MAX_TOKEN_GRID_SIZE} />
          </div>
        );
      }}
    </form.AppField>
  );
}

export function IconPresetField({
  assetPreview,
  form,
  onCrop,
  onUpload,
  onZoom,
  uploading,
  tokenType,
}: {
  assetPreview: string | null;
  form: TokenTemplateFormApi;
  onCrop?: () => void;
  onUpload: (file: File) => Promise<void>;
  onZoom?: () => void;
  uploading: boolean;
  tokenType: TokenTemplateFormApi['state']['values']['metadata']['type'];
}) {
  const { t } = useLingui();
  const [pickerOpen, setPickerOpen] = useState(false);

  const clearAssetPreview = () => {
    form.setFieldValue('iconAssetId', null);
  };
  return (
    <div className='portrait-controls relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3'>
      <button
        type='button'
        data-token-type={tokenType}
        onClick={onZoom}
        aria-label={t`Zoom portrait`}
        className='portrait-preview flex aspect-square h-auto w-full flex-col items-center overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft p-0'>
        {assetPreview ? (
          <img alt='' className='size-full object-cover' src={assetPreview} />
        ) : (
          <div className='grid size-full place-items-center'>
            <form.Subscribe
              selector={(state) => state.values.metadata.iconPreset}>
              {(iconPreset) => (
                <span className='text-5xl' aria-hidden='true'>
                  {iconPresets.find((preset) => preset.id === iconPreset)
                    ?.value ?? iconPresets[0].value}
                </span>
              )}
            </form.Subscribe>
          </div>
        )}
      </button>
      <FileField
        className='portrait-upload'
        label={t`Icon image`}
        allowed={imageFileExtensions}
        compact
        disabled={uploading}
        optional
        value={[]}
        onChange={async (files) => {
          const file = files[0];
          if (file) await onUpload(file);
        }}
      />
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={uploading}
        className='w-full'
        title={t`Choose from library`}
        onClick={() => setPickerOpen(true)}>
        <FolderOpen className='size-4' />
        <span className='portrait-library-label'>{t`Choose from library`}</span>
      </Button>
      <form.AppField name='metadata.iconPreset'>
        {(iconPresetField) => (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type='button'
                  size='icon'
                  variant='ghost'
                  aria-label={t`Select icon preset`}
                  title={t`Select icon preset`}
                  className='absolute -top-2 -left-4'>
                  <Images />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className='grid grid-cols-4 gap-1'>
                {iconPresets.map((preset) => (
                  <DropdownMenuItem
                    aria-label={`${t`Select icon preset`} ${preset.value}`}
                    data-token-type={tokenType}
                    className={cn(
                      'p-4',
                      preset.id === iconPresetField.state.value &&
                        tokenTypeSelectedClasses
                    )}
                    key={preset.id}
                    onClick={() => {
                      iconPresetField.handleChange(preset.id);
                      clearAssetPreview();
                    }}>
                    {preset.value}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {onCrop && (
              <Button
                type='button'
                size='icon'
                variant='ghost'
                className='absolute -top-2 -right-4'
                title={t`Crop and rotate icon`}
                aria-label={t`Crop and rotate icon`}
                onClick={onCrop}>
                <Crop />
              </Button>
            )}
          </>
        )}
      </form.AppField>
      <AssetPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        folder='tokens'
        title={t`Choose an icon`}
        onSelect={({ id }) => {
          form.setFieldValue('iconAssetId', id);
        }}
      />
    </div>
  );
}
function PublicField({
  form,
  tokenType,
}: {
  form: TokenTemplateFormApi;
  tokenType: TokenTemplateFormApi['state']['values']['metadata']['type'];
}) {
  const { t } = useLingui();

  return (
    <form.AppField name='public'>
      {({ CheckboxField, state }) => (
        <div className='flex items-start gap-2'>
          <div
            data-token-type={tokenType}
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full',
              state.value
                ? tokenTypeBadgeClasses
                : 'bg-muted text-muted-foreground'
            )}>
            <Globe2 className='size-4' />
          </div>
          <div className='grid gap-1'>
            <CheckboxField label={t`Public`} optional />
            <p className='text-xs leading-snug text-muted-foreground'>
              {t`Visible in public token template browsing.`}
            </p>
          </div>
        </div>
      )}
    </form.AppField>
  );
}
