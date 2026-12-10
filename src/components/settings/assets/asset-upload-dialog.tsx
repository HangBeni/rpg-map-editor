import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { FileField } from '@/components/fields/file-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { uploadAsset } from '@/server/upload-asset';
import type { UploadFolder } from '@/utils/asset-category';

type UploadResult = { id: string; mimeType: string; ext: string };

const FOLDER_LABELS: Record<UploadFolder, string> = {
  tiles: 'Tiles',
  tokens: 'Tokens',
  backgrounds: 'Backgrounds',
  models: 'Models',
  audio: 'Audio',
  gmHelpers: 'GM Helpers',
};

const FOLDER_EXTENSIONS: Record<UploadFolder, string[]> = {
  tiles: ['.jpg', '.jpeg', '.png', '.webp'],
  tokens: ['.jpg', '.jpeg', '.png', '.webp'],
  backgrounds: ['.jpg', '.jpeg', '.png', '.webp'],
  models: ['.glb', '.stl'],
  audio: ['.mp3', '.wav'],
  gmHelpers: ['.md', '.txt', '.jpg', '.jpeg', '.png', '.webp', '.mp3', '.wav'],
};

export function AssetUploadDialog({
  open,
  onOpenChange,
  defaultFolder,
  allowedFolders,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultFolder: UploadFolder;
  allowedFolders: UploadFolder[];
  onUploaded: (asset: UploadResult) => void;
}) {
  const { t } = useLingui();
  const [folder, setFolder] = useState<UploadFolder>(defaultFolder);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (open: boolean) => {
    if (open) {
      setFolder(defaultFolder);
      setName('');
      setFile(null);
      setError(null);
    }
    onOpenChange(open);
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);
      if (name.trim()) formData.append('name', name.trim());
      const asset = await uploadAsset({ data: formData });
      onUploaded(asset);
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : t`Upload failed`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Upload asset`}</DialogTitle>
          <DialogDescription>
            {t`Choose a folder and a file to upload.`}
          </DialogDescription>
        </DialogHeader>
        <div className='flex flex-col gap-4'>
          <div className='flex flex-col gap-2'>
            <label className='text-sm font-medium'>{t`Folder`}</label>
            <Select
              value={folder}
              onValueChange={(v) => {
                setFolder(v as UploadFolder);
                setFile(null);
              }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedFolders.map((f) => (
                  <SelectItem key={f} value={f}>
                    {FOLDER_LABELS[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className='flex flex-col gap-2'>
            <label className='text-sm font-medium'>{t`Name`}</label>
            <input
              className='h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50'
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t`Optional name`}
              maxLength={120}
            />
          </div>
          <FileField
            value={file ? [file] : []}
            onChange={(files) => setFile(files[0] ?? null)}
            allowed={FOLDER_EXTENSIONS[folder]}
          />
          {error && <p className='text-sm text-destructive'>{error}</p>}
        </div>
        <DialogFooter>
          <Button onClick={handleUpload} disabled={!file || uploading}>
            {uploading ? t`Uploading...` : t`Upload`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
