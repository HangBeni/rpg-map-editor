import { useLingui } from '@lingui/react/macro';
import { Crop, FolderOpen, Globe2, Images } from 'lucide-react';
import { useState } from 'react';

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
  const [portraitOpen, setPortraitOpen] = useState(false);
  return (
    <form.Subscribe
      selector={(state) => ({
        type: state.values.metadata.type,
        movementLabel: getMovementLabel(state.values.metadata.movementUnit),
        iconPreset: state.values.metadata.iconPreset,
      })}>
      {({ type: tokenType, iconPreset, movementLabel }) => (
        <>
          <section
            className='grid grid-cols-[minmax(0,1fr)] gap-6 rounded-folio-panel border border-t-[3px] border-folio-rule border-t-(--folio-accent) bg-folio-paper p-4 text-folio-ink @lg:grid-cols-[17rem_minmax(0,1fr)] @lg:p-6'
            aria-label={t`Identity`}>
            <div className='grid w-full min-w-0 gap-3 justify-self-center'>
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
            <div className='order-2 grid min-w-0 content-start gap-4 @lg:order-1'>
              <h1 className='sr-only'>{t`Character sheet`}</h1>
              <div className='grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 @lg:grid-cols-3'>
                <form.AppField name='name'>
                  {({ TextField }) => (
                    <TextField
                      aria-label={t`Name`}
                      label={t`Name`}
                      placeholder={t`New Template`}
                    />
                  )}
                </form.AppField>
                <div className='grid content-start gap-2'>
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
              </div>
              <form.AppField name='description'>
                {({ TextareaField }) => (
                  <TextareaField
                    aria-label={t`Description`}
                    label={t`Description`}
                    className='min-h-20'
                    optional
                    placeholder={t`Appearance, role, and background…`}
                  />
                )}
              </form.AppField>
              <PublicField form={form} tokenType={tokenType} />
            </div>
            <TokenSizeField
              form={form}
              assetPreview={assetPreview}
              className='order-1 @lg:order-2 @lg:col-span-2 @lg:max-w-xl'
            />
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
                  <p className='text-center text-xs text-muted-foreground'>{t`Compered to 1 x 1`}</p>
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
    <div className='relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3'>
      <button
        type='button'
        data-token-type={tokenType}
        onClick={onZoom}
        aria-label={t`Zoom portrait`}
        className='flex aspect-square h-auto w-full flex-col items-center overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft p-0'>
        {assetPreview ? (
          <img alt='' className='size-full object-cover' src={assetPreview} />
        ) : (
          <div className='grid place-items-center'>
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
        onClick={() => setPickerOpen(true)}>
        <FolderOpen className='size-4' />
        {t`Choose from library`}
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
                  className='absolute -top-2 -left-4'>
                  <Images />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className='grid grid-cols-4 gap-1'>
                {iconPresets.map((preset) => (
                  <DropdownMenuItem
                    aria-label={t`Select icon preset`}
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
        <div className='border-t pt-3'>
          <div className='flex items-start gap-3'>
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
            <div className='grid gap-1.5'>
              <CheckboxField label={t`Public`} optional />
              <p className='text-xs leading-relaxed text-muted-foreground'>
                {t`Visible in public token template browsing.`}
              </p>
            </div>
          </div>
        </div>
      )}
    </form.AppField>
  );
}
