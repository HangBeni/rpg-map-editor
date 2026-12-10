import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { FileUp } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ulid } from 'ulidx';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { TokenTemplateInventoryItem } from '@/db/schemas/token-template/metadata/validation';
import { uploadAsset } from '@/server/upload-asset';
import {
  MAX_TOKEN_IMPORT_BYTES,
  MAX_TOKEN_IMPORT_TEMPLATES,
  parseTokenImport,
  toImportedInventoryItem,
} from '@/utils/token-import';

import { TokenCatalogSearch } from './token-catalog-search';
import { TokenImportPreview } from './token-import-preview';

const maxFileSizeMiB = MAX_TOKEN_IMPORT_BYTES / (1024 * 1024);
const MAX_PORTRAIT_BYTES = 8 * 1024 * 1024;
const portraitExtensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

async function getPortraitFile(source: File | string, name: string) {
  if (typeof source !== 'string') {
    if (source.size > MAX_PORTRAIT_BYTES)
      throw new Error('Portrait is too large');
    return source;
  }

  const response = await fetch(source, {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(8_000),
  });
  const type = response.headers
    .get('content-type')
    ?.split(';')[0]
    ?.trim()
    .toLowerCase();
  const extension = type && portraitExtensions.get(type);
  if (
    !response.ok ||
    !response.body ||
    !extension ||
    Number(response.headers.get('content-length')) > MAX_PORTRAIT_BYTES
  ) {
    throw new Error('Portrait is unavailable or too large');
  }

  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_PORTRAIT_BYTES) {
      await reader.cancel();
      throw new Error('Portrait is too large');
    }
    chunks.push(value);
  }
  return new File(chunks, `${name.slice(0, 120)}.${extension}`, { type });
}

type ImportState =
  | { status: 'idle' | 'reading' }
  | { status: 'error'; message: string }
  | ({
      status: 'ready';
      json: string;
      requestId: string;
      catalogId?: string;
      catalogPortraitUrl?: string | null;
    } & Extract<ReturnType<typeof parseTokenImport>, { ok: true }>);

export function TokenImportDialog({
  className,
  compact,
  onImportItems,
}: {
  className?: string;
  compact?: boolean;
  onImportItems?: (items: TokenTemplateInventoryItem[]) => void;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const fileInputId = useId();
  const previewRegion = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileRead = useRef(0);
  const submitting = useRef(false);
  const uploadedPortraits = useRef(
    new Map<string, { source: string | File; id: string }>()
  );
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [source, setSource] = useState('catalog');
  const [portraitChoices, setPortraitChoices] = useState<
    Partial<Record<number, string | File | null>>
  >({});
  const [inventoryPortraitChoices, setInventoryPortraitChoices] = useState<
    Partial<Record<string, string | null>>
  >({});
  const [importState, setImportState] = useState<ImportState>({
    status: 'idle',
  });
  const title = onImportItems ? t`Import items` : t`Import tokens`;
  const tooLarge = t`The JSON file can be at most ${maxFileSizeMiB} MiB.`;

  const resetFile = () => {
    fileRead.current += 1;
    if (fileInput.current) fileInput.current.value = '';
    setImportState({ status: 'idle' });
    uploadedPortraits.current.clear();
    setPortraitChoices({});
    setInventoryPortraitChoices({});
  };

  const { mutateAsync } = useMutation(
    trpc.tokenTemplate.importJson.mutationOptions()
  );

  const prepareImport = (
    json: string,
    catalogId?: string,
    catalogPortraitUrl?: string | null
  ) => {
    uploadedPortraits.current.clear();
    setPortraitChoices({});
    setInventoryPortraitChoices({});
    const parsed = parseTokenImport(json);
    if (!parsed.ok) {
      const errors = {
        'invalid-json': t`This file does not contain valid JSON.`,
        unsupported: onImportItems
          ? t`No supported items found.`
          : t`No supported monsters, actors, or items found.`,
        'too-large': tooLarge,
        'too-many': t`You can import up to ${MAX_TOKEN_IMPORT_TEMPLATES} tokens per file.`,
      };
      setImportState({ status: 'error', message: errors[parsed.error] });
      return;
    }

    const templates = onImportItems
      ? parsed.templates.filter(
          (template) => template.metadata.type === 'neutral'
        )
      : parsed.templates;
    if (!templates.length) {
      setImportState({
        status: 'error',
        message: t`No supported items found.`,
      });
      return;
    }
    setImportState({
      ...parsed,
      templates,
      skipped: parsed.skipped + (parsed.templates.length - templates.length),
      status: 'ready',
      json,
      catalogId,
      catalogPortraitUrl,
      requestId: ulid(),
    });
  };

  const readFile = async (input: HTMLInputElement) => {
    if (submitting.current) return;
    const read = ++fileRead.current;
    const file = input.files?.[0];
    if (!file) {
      setImportState({ status: 'idle' });
      return;
    }
    if (file.size > MAX_TOKEN_IMPORT_BYTES) {
      setImportState({ status: 'error', message: tooLarge });
      return;
    }
    setImportState({ status: 'reading' });
    let json: string;
    try {
      json = await file.text();
    } catch {
      if (read !== fileRead.current) return;
      input.value = '';
      setImportState({ status: 'error', message: t`Could not read the file.` });
      return;
    }
    if (read === fileRead.current) prepareImport(json);
  };

  const preview = importState.status === 'ready' ? importState : undefined;
  const portraits = preview
    ? preview.templates.map((entry, index) => {
        const choice = portraitChoices[index];
        if (choice !== undefined) return choice;
        return (
          (index === 0 ? preview.catalogPortraitUrl : undefined) ??
          entry.portraitData ??
          null
        );
      })
    : [];
  const inventoryPortraits = preview
    ? preview.templates.map((entry, index) =>
        entry.metadata.inventory.map((_, itemIndex) => {
          const choice = inventoryPortraitChoices[`${index}:${itemIndex}`];
          return choice !== undefined
            ? choice
            : (entry.inventoryPortraits?.[itemIndex]?.portraitData ?? null);
        })
      )
    : [];
  const error =
    importState.status === 'error' ? importState.message : undefined;

  useLayoutEffect(() => {
    if (open && source === 'catalog' && preview) previewRegion.current?.focus();
  }, [open, source, preview]);

  const confirmImport = async () => {
    if (!preview || submitting.current) return;
    submitting.current = true;
    setIsPending(true);
    try {
      const uploadPortrait = async (
        key: string,
        portrait: string | File | null,
        name: string
      ) => {
        if (!portrait) return '';
        const uploaded = uploadedPortraits.current.get(key);
        if (uploaded?.source === portrait) return uploaded.id;
        try {
          const file = await getPortraitFile(portrait, name);
          const data = new FormData();
          data.set('file', file);
          data.set('folder', 'tokens');
          data.set('name', name);
          const { id } = await uploadAsset({ data });
          uploadedPortraits.current.set(key, { source: portrait, id });
          return id;
        } catch (cause) {
          throw new Error(t`Could not save the portrait for ${name}.`, {
            cause,
          });
        }
      };
      const iconAssetIds: string[] = [];
      const inventoryIconAssetIds: string[][] = [];
      for (const [index, entry] of preview.templates.entries()) {
        iconAssetIds.push(
          await uploadPortrait(
            String(index),
            portraits[index] ?? null,
            entry.name
          )
        );
        const itemPortraitIds: string[] = [];
        for (const [itemIndex, item] of entry.metadata.inventory.entries()) {
          itemPortraitIds.push(
            await uploadPortrait(
              `${index}:${itemIndex}`,
              inventoryPortraits[index]?.[itemIndex] ?? null,
              item.name
            )
          );
        }
        inventoryIconAssetIds.push(itemPortraitIds);
      }
      const hasPortraits = iconAssetIds.some((id) => !!id);
      const hasInventoryPortraits = inventoryIconAssetIds.some((ids) =>
        ids.some((id) => !!id)
      );
      if (hasPortraits || hasInventoryPortraits) {
        void queryClient.invalidateQueries({
          queryKey: trpc.asset.list.pathKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.asset.inventory.pathKey(),
        });
      }
      if (onImportItems) {
        onImportItems(
          preview.templates.map((entry, index) => ({
            ...toImportedInventoryItem(entry, index),
            iconAssetId: iconAssetIds[index] || undefined,
          }))
        );
        resetFile();
        setOpen(false);
        return;
      }
      const { count } = await mutateAsync({
        json: preview.json,
        requestId: preview.requestId,
        iconAssetIds: hasPortraits ? iconAssetIds : undefined,
        inventoryIconAssetIds: hasInventoryPortraits
          ? inventoryIconAssetIds
          : undefined,
      });
      void queryClient.invalidateQueries({
        queryKey: trpc.tokenTemplate.list.pathKey(),
      });
      void queryClient.invalidateQueries({
        queryKey: trpc.tokenTemplate.listTags.queryKey(),
      });
      toast.success(
        plural(count, {
          one: 'Imported # token',
          other: 'Imported # tokens',
        })
      );
      resetFile();
      setOpen(false);
    } catch (error) {
      toast.error(t`Could not import tokens`, {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      submitting.current = false;
      setIsPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (submitting.current) return;
        if (!next) resetFile();
        setOpen(next);
      }}>
      <DialogTrigger asChild>
        <Button
          type='button'
          variant={onImportItems ? 'ghost' : 'outline'}
          size={compact ? 'sm' : 'default'}
          className={className}>
          <FileUp className='size-4' />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent
        className='sm:max-w-3xl lg:max-w-4xl'
        showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {onImportItems
              ? t`Imported items are added to this inventory. Save the sheet to keep them.`
              : t`Imported tokens are private. Standalone items become neutral object tokens.`}
          </DialogDescription>
        </DialogHeader>
        <Tabs
          value={source}
          onValueChange={(value) => {
            if (submitting.current) return;
            resetFile();
            setSource(value);
          }}>
          <TabsList aria-label={t`Import source`}>
            <TabsTrigger value='catalog' disabled={isPending}>
              {t`5e catalog`}
            </TabsTrigger>
            <TabsTrigger value='file' disabled={isPending}>
              {t`JSON file`}
            </TabsTrigger>
          </TabsList>
          <TabsContent value='catalog'>
            {preview ? (
              <Button
                type='button'
                disabled={isPending}
                variant='outline'
                size='sm'
                onClick={resetFile}>
                {t`Choose another entry`}
              </Button>
            ) : open && source === 'catalog' ? (
              <TokenCatalogSearch
                itemOnly={!!onImportItems}
                onSelect={prepareImport}
              />
            ) : null}
          </TabsContent>
          <TabsContent value='file' className='grid gap-2'>
            <p className='text-sm text-muted-foreground'>
              {onImportItems
                ? t`Choose a 5etools item JSON file or a Foundry D&D5e item export.`
                : t`Choose a 5etools monster or item JSON file, or use Export Data on a Foundry D&D5e actor or item. Foundry groups monsters under NPC actors.`}
            </p>
            <Label htmlFor={fileInputId}>{t`JSON file`}</Label>
            <Input
              ref={fileInput}
              id={fileInputId}
              type='file'
              accept='.json,application/json'
              disabled={isPending}
              aria-invalid={!!error}
              aria-describedby={error ? `${fileInputId}-error` : undefined}
              onChange={(event) => void readFile(event.currentTarget)}
            />
          </TabsContent>
        </Tabs>
        {error && (
          <p
            id={`${fileInputId}-error`}
            role='alert'
            className='text-sm text-destructive'>
            {error}
          </p>
        )}
        <div
          role='status'
          className={
            importState.status === 'reading'
              ? 'text-sm text-muted-foreground'
              : 'sr-only'
          }>
          {importState.status === 'reading' && t`Reading file…`}
        </div>
        {preview && (
          <div
            ref={previewRegion}
            tabIndex={-1}
            className='min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring'>
            <TokenImportPreview
              key={preview.requestId}
              catalogId={preview.catalogId}
              catalogPortraitUrl={preview.catalogPortraitUrl}
              itemsOnly={!!onImportItems}
              portraits={portraits}
              inventoryPortraits={inventoryPortraits}
              onChangeInventoryPortrait={(index, itemIndex, portrait) => {
                setInventoryPortraitChoices((current) => ({
                  ...current,
                  [`${index}:${itemIndex}`]: portrait,
                }));
              }}
              onChangePortrait={(index, file) => {
                setPortraitChoices((current) => ({
                  ...current,
                  [index]: file,
                }));
              }}
              disabled={isPending}
              skipped={preview.skipped}
              templates={preview.templates}
            />
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button' variant='outline' disabled={isPending}>
              {t`Cancel`}
            </Button>
          </DialogClose>
          <Button
            type='button'
            disabled={!preview}
            loading={isPending}
            aria-busy={isPending}
            onClick={() => void confirmImport()}>
            {onImportItems ? t`Add to inventory` : title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
