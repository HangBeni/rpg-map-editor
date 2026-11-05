import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useNavigate,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { Layers, Plus, Upload } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader } from '@/components/ui/loader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { InventoryItem } from '@/trpc/routers/asset';
import type { AssetCategory } from '@/utils/asset-category';
import { useAppForm } from '@/utils/form';

import { AssetHelperList } from './asset-helper-list';
import { AssetHelperPreviewDialog } from './asset-helper-preview';
import { AssetImageGrid } from './asset-image-grid';
import { AssetModelList } from './asset-model-list';
import { AssetModelPreview } from './asset-model-preview';
import { AssetTileGrid } from './asset-tile-grid';
import { AssetUploadDialog } from './asset-upload-dialog';

type SectionKey = 'tiles' | 'tokens' | 'background' | 'models' | 'gmHelpers';

const SECTION_CATEGORIES: Record<SectionKey, AssetCategory[]> = {
  tiles: ['tile'],
  tokens: ['token'],
  background: ['background'],
  models: ['model'],
  gmHelpers: ['gmHelper', 'audio'],
};

const UPLOAD_FOLDER_BY_SECTION: Partial<
  Record<
    SectionKey,
    'tiles' | 'tokens' | 'backgrounds' | 'models' | 'gmHelpers'
  >
> = {
  tiles: 'tiles',
  tokens: 'tokens',
  background: 'backgrounds',
  models: 'models',
  gmHelpers: 'gmHelpers',
};

const SECTION_ORDER: SectionKey[] = [
  'tiles',
  'tokens',
  'background',
  'models',
  'gmHelpers',
];

export function AssetInventory() {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { tab } = useSearch({ from: '/_protected/settings/assets' });
  const activeSection: SectionKey = tab ?? 'tiles';
  const [uploadOpen, setUploadOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [complexOpen, setComplexOpen] = useState(false);
  const [renaming, setRenaming] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState<InventoryItem | null>(null);
  const [previewing, setPreviewing] = useState<InventoryItem | null>(null);
  const [previewingHelper, setPreviewingHelper] =
    useState<InventoryItem | null>(null);

  const inventory = useQuery(trpc.asset.inventory.queryOptions());
  const items = useMemo(() => inventory.data ?? [], [inventory.data]);

  const itemsBySection = useMemo(() => {
    const result: Record<SectionKey, InventoryItem[]> = {
      tiles: [],
      tokens: [],
      background: [],
      models: [],
      gmHelpers: [],
    };
    for (const item of items) {
      for (const key of SECTION_ORDER) {
        if (SECTION_CATEGORIES[key].some((c) => item.category.includes(c))) {
          result[key].push(item);
        }
      }
    }
    return result;
  }, [items]);

  const rename = useMutation(
    trpc.asset.rename.mutationOptions({
      onSuccess: async () => {
        toast.success(t`Name saved`);
        await queryClient.invalidateQueries({
          queryKey: trpc.asset.inventory.queryKey(),
        });
        setRenaming(null);
      },
      onError: (error) => {
        toast.error(t`Could not rename the asset`, {
          description: error.message,
        });
      },
    })
  );

  const remove = useMutation(
    trpc.asset.remove.mutationOptions({
      onSuccess: async () => {
        toast.success(t`Asset deleted`);
        await queryClient.invalidateQueries({
          queryKey: trpc.asset.inventory.queryKey(),
        });
        setDeleting(null);
      },
      onError: (error) => {
        toast.error(t`Could not delete the asset`, {
          description: error.message,
        });
        setDeleting(null);
      },
    })
  );

  const labels: Record<SectionKey, string> = {
    tiles: t`Tiles`,
    tokens: t`Tokens`,
    background: t`Background`,
    models: t`Models`,
    gmHelpers: t`GM helpers`,
  };

  const uploadFolder = UPLOAD_FOLDER_BY_SECTION[activeSection];
  const canUpload = uploadFolder !== undefined;

  const openManipulator = (id: string) => {
    window.open(`/asset/${id}`, '_blank');
  };

  return (
    <div className='settings-workspace mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5 px-4 py-5 **:focus-visible:transition-none! **:data-[slot=button]:shadow-none! **:data-[slot=button]:transition-none! **:data-[slot=input]:shadow-none! motion-reduce:**:animate-none! motion-reduce:**:transition-none! motion-reduce:**:data-[slot=button]:transform-none! sm:px-6 sm:py-6 [&_[data-slot=button][data-variant=outline]]:border-border!'>
      <header className='flex flex-wrap items-center justify-between gap-3'>
        <div className='min-w-0 flex-1 basis-48 space-y-1'>
          <h1 className='min-w-0 text-2xl font-semibold text-balance wrap-break-word'>{t`Your assets`}</h1>
          <p className='text-sm text-muted-foreground'>
            {t`Media you uploaded, organized by type`}
          </p>
        </div>
        {activeSection === 'tiles' && !inventory.isLoading && (
          <div className='flex flex-wrap gap-2'>
            <Button
              className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
              size='sm'
              type='button'
              disabled={formOpen}
              onClick={() => setFormOpen(true)}>
              <Plus className='size-3.5' />
              {t`Create tile`}
            </Button>
            <Button
              className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
              size='sm'
              type='button'
              variant='outline'
              disabled={complexOpen}
              onClick={() => setComplexOpen(true)}>
              <Layers className='size-3.5' />
              {t`Create complex tile`}
            </Button>
            <Button
              className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
              size='sm'
              type='button'
              variant='outline'
              onClick={() => setUploadOpen(true)}>
              <Upload aria-hidden className='size-3.5' />
              {t`Upload asset`}
            </Button>
          </div>
        )}
        {canUpload && activeSection !== 'tiles' && (
          <Button
            className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
            type='button'
            onClick={() => setUploadOpen(true)}>
            <Upload aria-hidden className='size-4' />
            {t`Upload`}
          </Button>
        )}
      </header>

      {inventory.isLoading ? (
        <Loader />
      ) : (
        <Tabs
          className='min-w-0 gap-4'
          value={activeSection}
          onValueChange={(v) =>
            navigate({
              to: '/settings/assets',
              search: { tab: v as SectionKey },
            })
          }>
          <TabsList
            className='grid! h-auto! w-full grid-cols-2 gap-1 p-1 shadow-none! sm:grid-cols-3 lg:grid-cols-5'
            aria-label={t`Your assets`}>
            {SECTION_ORDER.map((key) => (
              <TabsTrigger
                key={key}
                value={key}
                className='h-11 min-w-0 justify-between gap-2 px-3 shadow-none! transition-none! sm:h-9 pointer-coarse:h-11'>
                {labels[key]}
                <span className='text-xs tabular-nums'>
                  {itemsBySection[key].length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value='tiles' className='min-w-0'>
            <AssetTileGrid
              assets={itemsBySection.tiles}
              onRenameAsset={setRenaming}
              onDeleteAsset={setDeleting}
              formOpen={formOpen}
              setFormOpen={setFormOpen}
              complexOpen={complexOpen}
              setComplexOpen={setComplexOpen}
            />
          </TabsContent>
          <TabsContent value='tokens' className='min-w-0'>
            <AssetImageGrid
              items={itemsBySection.tokens}
              onRename={setRenaming}
              onDelete={setDeleting}
              onOpenManipulator={openManipulator}
            />
          </TabsContent>
          <TabsContent value='background' className='min-w-0'>
            <AssetImageGrid
              items={itemsBySection.background}
              onRename={setRenaming}
              onDelete={setDeleting}
              onOpenManipulator={openManipulator}
            />
          </TabsContent>
          <TabsContent value='models' className='min-w-0'>
            <AssetModelList
              items={itemsBySection.models}
              onRename={setRenaming}
              onDelete={setDeleting}
              onPreview={setPreviewing}
            />
          </TabsContent>
          <TabsContent value='gmHelpers' className='min-w-0'>
            <AssetHelperList
              items={itemsBySection.gmHelpers}
              onRename={setRenaming}
              onDelete={setDeleting}
              onPreview={setPreviewingHelper}
            />
          </TabsContent>
        </Tabs>
      )}

      {uploadFolder && (
        <AssetUploadDialog
          key={uploadFolder}
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          defaultFolder={uploadFolder}
          allowedFolders={[
            'tiles',
            'tokens',
            'backgrounds',
            'models',
            'gmHelpers',
          ]}
          onUploaded={() => {
            void queryClient.invalidateQueries({
              queryKey: trpc.asset.inventory.queryKey(),
            });
          }}
        />
      )}
      {renaming && (
        <AssetRenameDialog
          key={renaming.id}
          item={renaming}
          pending={rename.isPending}
          onClose={() => setRenaming(null)}
          onRename={(id, name) => rename.mutate({ id, name })}
        />
      )}
      <AssetModelPreview
        item={previewing}
        onClose={() => setPreviewing(null)}
      />
      <AssetHelperPreviewDialog
        item={previewingHelper}
        onClose={() => setPreviewingHelper(null)}
      />
      <BlockerDialog
        open={!!deleting}
        title={t`Delete this asset?`}
        description={t`This removes the file from your library. Assets still in use cannot be deleted.`}
        confirmLabel={t`Delete`}
        destructive
        pending={remove.isPending}
        onCancel={() => setDeleting(null)}
        onProceed={() => {
          if (deleting) remove.mutate({ id: deleting.id });
        }}
      />
    </div>
  );
}

function AssetRenameDialog({
  item,
  onRename,
  onClose,
  pending,
}: {
  item: InventoryItem;
  onRename: (id: string, name: string | null) => void;
  onClose: () => void;
  pending: boolean;
}) {
  const { t, i18n } = useLingui();

  const form = useAppForm({
    defaultValues: { name: item.name ?? '' },
    validators: {
      onSubmit: z.object({
        name: z.string().max(120, t`Name must be at most 120 characters`),
      }),
    },
    onSubmit: async ({ value }) => {
      onRename(item.id, value.name.trim() || null);
    },
  });

  useEffect(() => {
    if (form.state.submissionAttempts) {
      form.validate('submit');
    }
  }, [form, i18n.locale, form.validate, form.state.submissionAttempts]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Rename asset`}</DialogTitle>
          <DialogDescription>
            {t`Give this media a name you can find later`}
          </DialogDescription>
        </DialogHeader>
        <form
          className='grid gap-4'
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}>
          <form.AppForm>
            <form.AppField name='name'>
              {({ TextField }) => (
                <TextField
                  label={t`Name`}
                  placeholder={t`Name`}
                  disabled={pending}
                  autoFocus
                />
              )}
            </form.AppField>
            <DialogFooter className='gap-2'>
              <DialogClose asChild>
                <Button
                  className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
                  type='button'
                  variant='secondary'
                  disabled={pending}>
                  {t`Cancel`}
                </Button>
              </DialogClose>
              <form.SubmitButton
                className='w-full sm:w-auto'
                disabled={pending}>
                {t`Save`}
              </form.SubmitButton>
            </DialogFooter>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}
