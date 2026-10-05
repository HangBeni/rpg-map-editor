import { useLingui } from '@lingui/react/macro';
import { Globe2, Images, Minus, Plus } from 'lucide-react';
import type { RefObject } from 'react';

import type { TokenMetadataFormApi } from '@/components/pages/token-template/metadata-section-tabs';
import { TypeSelect } from '@/components/pages/token-template/type-select';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils';
import {
  tokenTypeBadgeClasses,
  tokenTypeHoverBorderClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

type TokenTemplateFormApi = TokenMetadataFormApi;

export function BasicInfoSection({
  assetPreview,
  fileInputRef,
  form,
  onUpload,
  uploading,
}: {
  assetPreview: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  form: TokenTemplateFormApi;
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
}) {
  const { t } = useLingui();
  return (
    <form.Subscribe selector={(state) => state.values.metadata.type}>
      {(tokenType) => (
        <section
          className='grid grid-cols-[minmax(0,1fr)] gap-6 rounded-folio-panel border border-t-[3px] border-folio-rule border-t-(--folio-accent) bg-folio-paper p-4 text-folio-ink @lg:grid-cols-[10rem_minmax(0,1fr)] @lg:p-6 @min-[58rem]:grid-cols-[11rem_minmax(0,1fr)]'
          aria-label={t`Identity`}>
          <div className='grid w-full max-w-52 min-w-0 gap-3 justify-self-center'>
            <IconPresetField
              assetPreview={assetPreview}
              fileInputRef={fileInputRef}
              form={form}
              onUpload={onUpload}
              uploading={uploading}
              tokenType={tokenType}
            />
            <TokenSizeField form={form} assetPreview={assetPreview} />
          </div>
          <div className='grid min-w-0 content-start gap-4'>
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
                    aria-label={t`Movement`}
                    label={t`Movement`}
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
        </section>
      )}
    </form.Subscribe>
  );
}
export function TokenSizeField({
  form,
  assetPreview,
}: {
  form: TokenTemplateFormApi;
  assetPreview: string | null;
}) {
  const { t } = useLingui();
  return (
    <form.AppField name='metadata.gridSize'>
      {(field) => {
        const size = field.state.value;
        // Both samples share a cell scale, even at the maximum 10x10 size.
        const cellSize = 128 / (size + 2);
        return (
          <div className='space-y-3'>
            <form.Subscribe
              selector={(state) => state.values.metadata.iconPreset}>
              {(iconPreset) => (
                <div className='rounded-md border bg-folio-paper p-3'>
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
                  <p className='mt-2 text-center text-xs text-muted-foreground'>{t`Compared with a 1 × 1 token`}</p>
                </div>
              )}
            </form.Subscribe>
            <div className='flex items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='icon'
                aria-label={t`Decrease token size`}
                disabled={size <= 1}
                onClick={() => field.handleChange(size - 1)}>
                <Minus />
              </Button>
              <output
                aria-label={t`Token size (cells)`}
                className='flex-1 text-center text-sm tabular-nums'>
                {size} × {size}
              </output>
              <Button
                type='button'
                variant='outline'
                size='icon'
                aria-label={t`Increase token size`}
                disabled={size >= 10}
                onClick={() => field.handleChange(size + 1)}>
                <Plus />
              </Button>
            </div>
          </div>
        );
      }}
    </form.AppField>
  );
}

export function IconPresetField({
  assetPreview,
  fileInputRef,
  form,
  onUpload,
  uploading,
  tokenType,
}: {
  assetPreview: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  form: TokenTemplateFormApi;
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
  tokenType: TokenTemplateFormApi['state']['values']['metadata']['type'];
}) {
  const { t } = useLingui();

  const clearAssetPreview = () => {
    form.setFieldValue('iconAssetId', null);
  };
  return (
    <div className='relative grid gap-3'>
      <input
        accept='image/jpeg,image/png,image/webp'
        className='hidden'
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) await onUpload(file);
        }}
        ref={fileInputRef}
        type='file'
      />
      <Button
        data-token-type={tokenType}
        className={cn(
          'flex aspect-square h-auto w-full flex-col gap-2 overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft p-0 hover:bg-accent hover:text-foreground',
          tokenTypeHoverBorderClasses
        )}
        aria-label={t`Upload image`}
        onClick={() => fileInputRef.current?.click()}
        type='button'>
        {assetPreview ? (
          <img alt='' className='size-full object-cover' src={assetPreview} />
        ) : (
          <>
            <form.Subscribe
              selector={(state) => state.values.metadata.iconPreset}>
              {(iconPreset) => (
                <span className='text-5xl' aria-hidden='true'>
                  {iconPresets.find((preset) => preset.id === iconPreset)
                    ?.value ?? iconPresets[0].value}
                </span>
              )}
            </form.Subscribe>
            <span className='text-xs'>
              {uploading ? t`Uploading…` : t`Upload image`}
            </span>
          </>
        )}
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
                  className='absolute -top-2 -left-2'>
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
          </>
        )}
      </form.AppField>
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
