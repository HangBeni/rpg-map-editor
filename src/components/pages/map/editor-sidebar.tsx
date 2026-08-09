import { Trans, useLingui } from '@lingui/react/macro';
import { parse } from 'cookie-es';
import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react';
import * as React from 'react';

import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { MOBILE_BREAKPOINT } from '@/hooks/use-mobile';
import { cn } from '@/utils';

const PANEL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

type EditorPanelSide = 'left' | 'right';

function readStoredPanelOpen(storageKey: string) {
  if (typeof document === 'undefined') return null;

  try {
    const localValue = window.localStorage.getItem(storageKey);
    if (localValue === 'true') return true;
    if (localValue === 'false') return false;
  } catch {
    // Storage can be unavailable in hardened browser contexts.
    console.error(
      'Unable to access localStorage, falling back to cookies for panel state.'
    );
  }

  const cookieValue = parse(document.cookie)[storageKey];
  if (cookieValue === 'true') return true;
  if (cookieValue === 'false') return false;
  return null;
}

function writeStoredPanelOpen(storageKey: string, open: boolean) {
  try {
    window.localStorage.setItem(storageKey, String(open));
  } catch {
    // Cookie fallback still keeps the preference.
    console.error(
      'Unable to access localStorage, falling back to cookies for panel state.'
    );
  }

  // biome-ignore lint/suspicious/noDocumentCookie: Preference must be visible to SSR loaders.
  document.cookie = `${storageKey}=${open}; path=/; max-age=${PANEL_COOKIE_MAX_AGE}; samesite=lax`;
}

function useStoredPanelOpen(storageKey: string) {
  const [open, setOpenState] = React.useState(true);
  const [isSheet, setIsSheet] = React.useState(false);

  React.useEffect(() => {
    const mediaQuery = window.matchMedia(
      `(max-width: ${MOBILE_BREAKPOINT - 1}px)`
    );

    const syncPanelState = () => {
      const storedOpen = readStoredPanelOpen(storageKey);
      const sheetMode = mediaQuery.matches;
      setIsSheet(sheetMode);
      setOpenState(storedOpen ?? !sheetMode);
    };

    syncPanelState();
    mediaQuery.addEventListener('change', syncPanelState);

    return () => mediaQuery.removeEventListener('change', syncPanelState);
  }, [storageKey]);

  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      setOpenState(nextOpen);
      writeStoredPanelOpen(storageKey, nextOpen);
    },
    [storageKey]
  );

  return { isSheet, open, setOpen };
}

function EditorPanelToggle({
  label,
  onOpenChange,
  open,
  placement = 'floating',
  side,
}: {
  label: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  placement?: 'floating' | 'sheet';
  side: EditorPanelSide;
}) {
  const Icon =
    side === 'left'
      ? open
        ? PanelLeftClose
        : PanelLeftOpen
      : open
        ? PanelRightClose
        : PanelRightOpen;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          className={cn(
            'size-9 border border-zinc-700 bg-zinc-950/95 text-zinc-300 shadow-black/30 shadow-lg backdrop-blur transition-[left,right,background-color,color,border-color] hover:border-zinc-500 hover:bg-zinc-800 hover:text-zinc-100',
            placement === 'sheet' && 'absolute top-3 right-3 z-10',
            placement === 'floating' && [
              'fixed top-14 z-60',
              side === 'left' ? 'left-3' : 'right-3',
              side === 'left' && open && 'md:left-67',
              side === 'right' && open && 'md:right-75',
            ]
          )}
          onClick={() => onOpenChange(!open)}
          size='icon'
          type='button'
          variant='outline'>
          <Icon className='size-4' />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side === 'left' ? 'right' : 'left'}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function EditorSheetCloseButton({
  label,
  onClose,
}: {
  label: string;
  onClose: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          className='size-9 border border-zinc-700 bg-zinc-950/95 text-zinc-300 shadow-black/30 shadow-lg backdrop-blur transition-colors hover:border-zinc-500 hover:bg-zinc-800 hover:text-zinc-100'
          onClick={onClose}
          size='icon'
          type='button'
          variant='outline'>
          <X className='size-4' />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function EditorSidePanel({
  children,
  onOpenChange,
  open: controlledOpen,
  side,
  storageKey,
  title,
  widthClassName,
}: {
  children: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  side: EditorPanelSide;
  storageKey: string;
  title: string;
  widthClassName: string;
}) {
  const { t } = useLingui();
  const {
    isSheet,
    open: storedOpen,
    setOpen: setStoredOpen,
  } = useStoredPanelOpen(storageKey);
  const open = controlledOpen ?? storedOpen;
  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      setStoredOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, setStoredOpen]
  );
  const label = open ? t`Close ${title}` : t`Open ${title}`;

  return (
    <>
      {(!isSheet || !open) && (
        <EditorPanelToggle
          label={label}
          onOpenChange={setOpen}
          open={open}
          side={side}
        />
      )}

      {isSheet ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            className='w-[min(22rem,calc(100vw-1.5rem))] gap-0 border-zinc-800 bg-[#111418] p-0 text-zinc-100 [&>button]:hidden'
            onSubmit={() => setOpen(false)}
            side={side}
            showCloseButton={false}>
            <SheetHeader className='flex h-12 shrink-0 flex-row items-center justify-between border-zinc-800 border-b px-3 py-0'>
              <SheetTitle className='font-semibold text-sm text-zinc-200'>
                {title}
              </SheetTitle>
              <SheetDescription className='sr-only'>
                <Trans>Editor side panel.</Trans>
              </SheetDescription>
              <EditorSheetCloseButton
                label={label}
                onClose={() => setOpen(false)}
              />
            </SheetHeader>
            {children}
          </SheetContent>
        </Sheet>
      ) : (
        open && (
          <aside
            className={cn(
              'hidden shrink-0 flex-col border-zinc-800 bg-[#111418] md:flex',
              side === 'left' ? 'border-r' : 'border-l',
              widthClassName
            )}>
            {children}
          </aside>
        )
      )}
    </>
  );
}

export function SidebarPanel({
  children,
  count,
  icon,
  title,
  value,
}: {
  children: React.ReactNode;
  count: number;
  icon: React.ReactNode;
  title: React.ReactNode;
  value: string;
}) {
  return (
    <AccordionItem
      className='overflow-hidden rounded-md border border-zinc-800 bg-zinc-950/30'
      value={value}>
      <AccordionTrigger className='h-8 items-center bg-zinc-800/70 px-3 py-0 font-bold text-xs text-zinc-300 uppercase tracking-wide hover:no-underline [&>svg]:text-zinc-500'>
        <span className='flex items-center gap-2'>
          {icon}
          {title}
        </span>
        <span className='ml-auto flex items-center gap-2'>
          <Badge
            variant='secondary'
            className='bg-zinc-700 px-1.5 text-[10px] text-zinc-300'>
            {count}
          </Badge>
        </span>
      </AccordionTrigger>
      <AccordionContent className='p-3 pb-3'>{children}</AccordionContent>
    </AccordionItem>
  );
}
