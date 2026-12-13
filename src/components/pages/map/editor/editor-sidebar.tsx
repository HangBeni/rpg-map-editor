import { t } from '@lingui/core/macro';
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
import { cn } from '@/utils';

const PANEL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const PANEL_MIN_WIDTH_REM = 10;
const PANEL_MAX_WIDTH_REM = 40;
type EditorPanelSide = 'left' | 'right';
const EditorSidePanelCloseContext = React.createContext<(() => void) | null>(
  null
);

/**
 * Closes the surrounding {@link EditorSidePanel} when it is rendered as a
 * mobile sheet. No-op on desktop or outside a panel.
 */
export function useEditorSidePanelClose() {
  return React.useContext(EditorSidePanelCloseContext);
}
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

  // The cookie keeps the preference visible to SSR loaders.
  document.cookie = `${storageKey}=${open}; path=/; max-age=${PANEL_COOKIE_MAX_AGE}; samesite=lax`;
}
function parseWidthRem(widthClassName: string) {
  // Tailwind spacing classes are 0.25rem per unit (w-92 = 23rem).
  const match = /w-(\d+)/.exec(widthClassName);
  return match ? Number(match[1]) * 0.25 : 16;
}
function readStoredPanelWidth(storageKey: string, fallback: number) {
  if (typeof window === 'undefined') return fallback;
  try {
    const value = Number(window.localStorage.getItem(`${storageKey}_width`));
    if (
      Number.isFinite(value) &&
      value >= PANEL_MIN_WIDTH_REM &&
      value <= PANEL_MAX_WIDTH_REM
    ) {
      return value;
    }
  } catch {
    // Storage can be unavailable in hardened browser contexts.
  }
  return fallback;
}
function useStoredPanelOpen(storageKey: string) {
  const [open, setOpenState] = React.useState(false);
  const [isSheet, setIsSheet] = React.useState(false);
  React.useEffect(() => {
    const mediaQuery = window.matchMedia(
      '(max-width: 1023px), (pointer: coarse)'
    );
    const syncPanelState = () => {
      const storedOpen = readStoredPanelOpen(storageKey);
      const sheetMode = mediaQuery.matches;
      setIsSheet(sheetMode);
      setOpenState(sheetMode ? false : (storedOpen ?? false));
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
  return {
    isSheet,
    open,
    setOpen,
  };
}

function EditorPanelToggle({
  buttonRef,
  label,
  onOpenChange,
  open,
  side,
  widthRem,
}: {
  buttonRef?: React.Ref<HTMLButtonElement>;
  label: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  side: EditorPanelSide;
  widthRem: number;
}) {
  const Icon =
    side === 'left'
      ? open
        ? PanelLeftClose
        : PanelLeftOpen
      : open
        ? PanelRightClose
        : PanelRightOpen;
  const offset = open ? `calc(${widthRem}rem + 1rem)` : '0.75rem';
  return (
    <Tooltip>
      <TooltipTrigger asChild data-panel-side={side} aria-expanded={open}>
        <Button
          ref={buttonRef}
          aria-label={label}
          className='fixed top-3 z-60 size-11 border border-input bg-popover text-foreground shadow-lg transition-[left,right,background-color,color,border-color] hover:border-ring hover:bg-accent hover:text-foreground'
          style={side === 'left' ? { left: offset } : { right: offset }}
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
function PanelResizeHandle({
  getStartWidth,
  onResize,
  onEnd,
  side,
}: {
  getStartWidth: () => number;
  onResize: (widthRem: number) => void;
  onEnd: () => void;
  side: EditorPanelSide;
}) {
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = getStartWidth();
    const handleMove = (moveEvent: PointerEvent) => {
      const delta =
        (side === 'left'
          ? moveEvent.clientX - startX
          : startX - moveEvent.clientX) / 16;
      onResize(startWidth + delta);
    };
    const handleUp = () => {
      target.removeEventListener('pointermove', handleMove);
      target.removeEventListener('pointerup', handleUp);
      target.removeEventListener('pointercancel', handleUp);
      onEnd();
    };
    target.addEventListener('pointermove', handleMove);
    target.addEventListener('pointerup', handleUp);
    target.addEventListener('pointercancel', handleUp);
  };
  return (
    <div
      aria-hidden
      className={cn(
        'absolute inset-y-0 z-10 w-3 cursor-col-resize touch-none',
        side === 'left' ? 'right-0' : 'left-0'
      )}
      onPointerDown={handlePointerDown}
    />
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
          className='size-11 border border-input bg-popover text-foreground shadow-lg transition-colors hover:border-ring hover:bg-accent hover:text-foreground'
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
  const {
    isSheet,
    open: storedOpen,
    setOpen: setStoredOpen,
  } = useStoredPanelOpen(storageKey);
  const open = controlledOpen ?? storedOpen;
  const [widthRem, setWidthRem] = React.useState(() =>
    parseWidthRem(widthClassName)
  );
  const widthRef = React.useRef(widthRem);
  React.useEffect(() => {
    const width = readStoredPanelWidth(
      storageKey,
      parseWidthRem(widthClassName)
    );
    widthRef.current = width;
    // oxlint-disable-next-line react/set-state-in-effect -- Restore browser storage after hydration.
    setWidthRem(width);
  }, [storageKey, widthClassName]);
  const asideRef = React.useRef<HTMLElement | null>(null);
  const toggleRef = React.useRef<HTMLButtonElement | null>(null);

  const handleResize = React.useCallback(
    (width: number) => {
      const clamped = Math.min(
        PANEL_MAX_WIDTH_REM,
        Math.max(PANEL_MIN_WIDTH_REM, width)
      );
      widthRef.current = clamped;
      if (asideRef.current) asideRef.current.style.width = `${clamped}rem`;
      if (toggleRef.current) {
        const offset = open ? `calc(${clamped}rem + 1rem)` : '0.75rem';
        if (side === 'left') toggleRef.current.style.left = offset;
        else toggleRef.current.style.right = offset;
      }
    },
    [side, open]
  );
  const handleResizeEnd = React.useCallback(() => {
    setWidthRem(widthRef.current);
    try {
      window.localStorage.setItem(
        `${storageKey}_width`,
        String(widthRef.current)
      );
    } catch {
      // Width preference is lost; the default width still applies.
    }
  }, [storageKey]);
  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      setStoredOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, setStoredOpen]
  );
  const label = open ? t`Close` : title;
  const closeIfSheet = React.useCallback(() => {
    if (isSheet) setOpen(false);
  }, [isSheet, setOpen]);
  return (
    <EditorSidePanelCloseContext.Provider value={closeIfSheet}>
      <>
        {(!isSheet || !open) && (
          <EditorPanelToggle
            buttonRef={toggleRef}
            label={label}
            onOpenChange={setOpen}
            open={open}
            side={side}
            widthRem={widthRem}
          />
        )}

        {isSheet ? (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent
              data-token-drag-cancel-zone='true'
              className='w-[min(22rem,calc(100vw-1.5rem))] gap-0 border-border bg-popover p-0 text-foreground [&>button]:hidden'
              side={side}
              showCloseButton={false}>
              <SheetHeader className='flex h-12 shrink-0 flex-row items-center justify-between border-b border-border px-3 py-0'>
                <SheetTitle className='text-sm font-semibold text-foreground'>
                  {title}
                </SheetTitle>
                <SheetDescription className='sr-only'>
                  {t`Editor side panel.`}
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
              ref={asideRef}
              data-token-drag-cancel-zone='true'
              className={cn(
                'pxl-panel absolute top-8 bottom-12 z-40 flex flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-xl',
                side === 'left' ? 'left-2' : 'right-2'
              )}
              style={{ width: `${widthRem}rem` }}>
              <PanelResizeHandle
                getStartWidth={() => widthRef.current}
                onResize={handleResize}
                onEnd={handleResizeEnd}
                side={side}
              />
              {children}
            </aside>
          )
        )}
      </>
    </EditorSidePanelCloseContext.Provider>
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
      className='rounded-md border border-border bg-muted/40'
      value={value}>
      <AccordionTrigger className='h-8 items-center bg-muted px-3 py-0 text-xs font-semibold text-foreground hover:no-underline [&>svg]:text-muted-foreground'>
        <span className='flex items-center gap-2'>
          {icon}
          {title}
        </span>
        <span className='ml-auto flex items-center gap-2'>
          <Badge
            variant='secondary'
            className='bg-accent px-1.5 text-[10px] text-foreground'>
            {count}
          </Badge>
        </span>
      </AccordionTrigger>
      <AccordionContent className='p-1'>{children}</AccordionContent>
    </AccordionItem>
  );
}
