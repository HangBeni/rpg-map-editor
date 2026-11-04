import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Library, Upload } from 'lucide-react';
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
import { useAppForm } from '@/utils/form';

import { AssetAudioList } from './asset-audio-list';
import { AssetHelperList } from './asset-helper-list';
import { AssetImageGrid } from './asset-image-grid';
import { AssetModelList } from './asset-model-list';
import { AssetModelPreview } from './asset-model-preview';
import { AssetUploadDialog } from './asset-upload-dialog';

type SectionKey =
  | 'tiles'
  | 'tokens'
  | 'background'
  | 'models'
  | 'audio'
  | 'gmHelpers';

const SECTION_CATEGORIES: Record<SectionKey, string> = {
  tiles: 'tile',
  tokens: 'token',
  background: 'background',
  models: 'model',
  audio: 'audio',
  gmHelpers: 'gmHelper',
};

const UPLOAD_FOLDER_BY_SECTION: Partial<
  Record<SectionKey, 'tiles' | 'tokens' | 'backgrounds' | 'models' | 'audio'>
> = {
  tiles: 'tiles',
  tokens: 'tokens',
  background: 'backgrounds',
  models: 'models',
  audio: 'audio',
};

const SECTION_ORDER: SectionKey[] = [
  'tiles',
  'tokens',
  'background',
  'models',
  'audio',
  'gmHelpers',
];

export function AssetInventory() {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const queryClient = useQueryClient();

  const [activeSection, setActiveSection] = useState<SectionKey>('tiles');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [renaming, setRenaming] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState<InventoryItem | null>(null);
  const [previewing, setPreviewing] = useState<InventoryItem | null>(null);

  const inventory = useQuery(trpc.asset.inventory.queryOptions());
  const items = useMemo(() => inventory.data ?? [], [inventory.data]);

  const itemsBySection = useMemo(() => {
    const result: Record<SectionKey, InventoryItem[]> = {
      tiles: [],
      tokens: [],
      background: [],
      models: [],
      audio: [],
      gmHelpers: [],
    };
    for (const item of items) {
      for (const key of SECTION_ORDER) {
        if (item.category.includes(SECTION_CATEGORIES[key] as never)) {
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
    audio: t`Audio`,
    gmHelpers: t`GM helpers`,
  };

  const uploadFolder = UPLOAD_FOLDER_BY_SECTION[activeSection];
  const canUpload = uploadFolder !== undefined;

  const openManipulator = (id: string) => {
    window.open(`/asset/${id}`, '_blank');
  };

  return (
    <div className='mx-auto flex w-full max-w-320 flex-col gap-6 p-6'>
      <header className='flex items-center justify-between gap-4'>
        <div className='flex items-center gap-3'>
          <Library className='size-6 text-primary' />
          <div>
            <h1 className='text-lg font-semibold'>{t`Your assets`}</h1>
            <p className='text-sm text-muted-foreground'>
              {t`Media you uploaded, organized by type`}
            </p>
          </div>
        </div>
        {canUpload && (
          <Button onClick={() => setUploadOpen(true)}>
            <Upload className='size-4' />
            {t`Upload`}
          </Button>
        )}
      </header>

      {inventory.isLoading ? (
        <Loader />
      ) : (
        <Tabs
          value={activeSection}
          onValueChange={(v) => setActiveSection(v as SectionKey)}>
          <TabsList className='w-full justify-start overflow-x-auto'>
            {SECTION_ORDER.map((key) => (
              <TabsTrigger key={key} value={key}>
                {labels[key]} ({itemsBySection[key].length})
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value='tiles' className='mt-4'>
            <AssetImageGrid
              items={itemsBySection.tiles}
              onRename={setRenaming}
              onDelete={setDeleting}
              onOpenManipulator={openManipulator}
            />
          </TabsContent>
          <TabsContent value='tokens' className='mt-4'>
            <AssetImageGrid
              items={itemsBySection.tokens}
              onRename={setRenaming}
              onDelete={setDeleting}
              onOpenManipulator={openManipulator}
            />
          </TabsContent>
          <TabsContent value='background' className='mt-4'>
            <AssetImageGrid
              items={itemsBySection.background}
              onRename={setRenaming}
              onDelete={setDeleting}
              onOpenManipulator={openManipulator}
            />
          </TabsContent>
          <TabsContent value='models' className='mt-4'>
            <AssetModelList
              items={itemsBySection.models}
              onRename={setRenaming}
              onDelete={setDeleting}
              onPreview={setPreviewing}
            />
          </TabsContent>
          <TabsContent value='audio' className='mt-4'>
            <AssetAudioList
              items={itemsBySection.audio}
              onRename={setRenaming}
              onDelete={setDeleting}
            />
          </TabsContent>
          <TabsContent value='gmHelpers' className='mt-4'>
            <AssetHelperList
              items={itemsBySection.gmHelpers}
              onRename={setRenaming}
              onDelete={setDeleting}
            />
          </TabsContent>
        </Tabs>
      )}

      {uploadFolder && (
        <AssetUploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          defaultFolder={uploadFolder}
          allowedFolders={['tiles', 'tokens', 'backgrounds', 'models', 'audio']}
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
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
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
