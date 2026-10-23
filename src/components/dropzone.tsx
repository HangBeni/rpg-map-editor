import { useLingui } from '@lingui/react/macro';
import {
  DownloadCloud,
  File,
  type LucideIcon,
  Trash,
  UploadCloud,
} from 'lucide-react';
import type React from 'react';
import { type ChangeEvent, forwardRef, useRef } from 'react';

import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils';

interface DropzonePreviewProps {
  show: boolean;
  url?: string;
  icon?: LucideIcon;
}

interface DropzoneRemoveButtonProps {
  show: boolean;
  onClick: () => void;
  label?: string;
  icon?: LucideIcon;
}

type DropzoneCommonProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'multiple'
> & {
  className?: string;
  allowed?: string[];
  compact?: boolean;
  handleOnDrop: (acceptedFiles: FileList | null) => void;
};

// Allow preview and remove button props only when multiple is false
type DropzoneProps = DropzoneCommonProps &
  (
    | {
        multiple?: false;
        preview?: DropzonePreviewProps;
        removeButton?: DropzoneRemoveButtonProps;
      }
    | {
        multiple: true;
        preview?: never;
        removeButton?: never;
      }
  );

const Dropzone = forwardRef<HTMLDivElement, DropzoneProps>(
  ({ allowed, className, compact, handleOnDrop, ...props }, ref) => {
    const { t } = useLingui();
    const inputRef = useRef<HTMLInputElement | null>(null);

    const clearInput = () => {
      if (!inputRef.current) return;
      // Clearing the value ensures selecting/dropping the same file again
      // still triggers a change event
      inputRef.current.value = '';
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();

      const { files } = e.dataTransfer;

      if (allowed?.length && files?.length) {
        const isAllowed = Array.from(files).every((file) =>
          allowed.some((ext) =>
            file.name.toLowerCase().endsWith(ext.toLowerCase())
          )
        );

        if (!isAllowed) {
          handleOnDrop(null);
          clearInput();
          return;
        }
      }

      if (inputRef.current) {
        inputRef.current.files = files;
        handleOnDrop(files);
        clearInput();
      }
    };

    const handleButtonClick = () => {
      inputRef.current?.click();
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
      handleOnDrop(e.target.files);
      clearInput();
    };

    if (compact && !props.multiple) {
      return (
        <Card
          ref={ref}
          className={cn(
            '@container border-2 border-dashed bg-muted hover:cursor-pointer hover:border-muted-foreground/50',
            className
          )}>
          <CardContent
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={handleButtonClick}>
            <div className='flex flex-col gap-2 text-muted-foreground sm:flex-row sm:items-center'>
              <div className='flex min-w-0 flex-1 items-center gap-2'>
                <File className='size-4 shrink-0' aria-hidden='true' />
                <span className='truncate text-sm'>
                  {t`Drop a file here or click to upload`}
                </span>
              </div>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='shrink-0'>
                <UploadCloud className='size-4' />
                {t`Upload`}
              </Button>
              <Input
                {...props}
                value={undefined}
                ref={inputRef}
                type='file'
                className='hidden'
                onChange={handleChange}
                accept={allowed ? allowed.join(',') : undefined}
              />
            </div>
          </CardContent>
        </Card>
      );
    }

    return (
      <Card
        ref={ref}
        className={cn(
          '@container border-2 border-dashed bg-muted hover:cursor-pointer hover:border-muted-foreground/50',
          className
        )}>
        <CardContent
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={handleButtonClick}>
          {/* Row layout only fits when the dropzone itself is wide enough, so it keys off the card's own width, not the viewport */}
          <div className='flex flex-col items-center justify-center gap-4 text-muted-foreground @lg:flex-row'>
            {!props.multiple && (
              <div className='w-full max-w-48 min-w-0'>
                <AspectRatio className='flex items-center justify-center rounded-lg bg-muted-foreground/10'>
                  {props.preview?.show && props.preview.url && (
                    <img
                      src={props.preview.url}
                      alt={t`Employee`}
                      className='size-full rounded-md object-cover'
                    />
                  )}
                  {!props.preview?.url &&
                    (props.preview?.icon ? (
                      <props.preview.icon className='size-8 text-muted-foreground' />
                    ) : (
                      <File className='size-8 text-muted-foreground' />
                    ))}
                </AspectRatio>
              </div>
            )}
            <div className='w-full min-w-0 space-y-2'>
              <div className='text-center font-medium @lg:text-left'>
                {props.multiple
                  ? t`Drop files here or click to upload`
                  : t`Drop a file here or click to upload`}
              </div>
              <div className='flex flex-col items-start gap-2 @lg:flex-row @lg:items-center'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='w-full @lg:w-auto'>
                  <UploadCloud className='size-4' />
                  {t`Upload`}
                </Button>
                {props.preview?.url && (
                  <a
                    href={props.preview.url}
                    target='_blank'
                    rel='noreferrer'
                    className={cn(
                      buttonVariants({ variant: 'ghost', size: 'sm' }),
                      'size-4 w-full @lg:w-max'
                    )}
                    onClick={(e) => e.stopPropagation()}>
                    <DownloadCloud />
                    {t`Download`}
                  </a>
                )}
                {props.removeButton?.show && (
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      props.removeButton?.onClick();
                    }}
                    className='w-full @lg:w-auto'>
                    {props.removeButton.icon ? (
                      <props.removeButton.icon className='size-4' />
                    ) : (
                      <Trash className='size-4' />
                    )}
                    {props.removeButton.label || t`Remove`}
                  </Button>
                )}
              </div>
            </div>
            <Input
              {...props}
              value={undefined}
              ref={inputRef}
              type='file'
              className={cn('hidden', className)}
              onChange={handleChange}
              accept={allowed ? allowed.join(',') : undefined}
            />
          </div>
        </CardContent>
      </Card>
    );
  }
);

Dropzone.displayName = 'Dropzone';

export default Dropzone;
