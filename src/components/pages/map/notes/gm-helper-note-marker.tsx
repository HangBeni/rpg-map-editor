import { useLingui } from '@lingui/react/macro';
import { ScrollText } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';

export function GmHelperNoteMarker({
  notes,
  cellSize,
  onOpen,
}: {
  notes: GmHelperNote[];
  cellSize: number;
  onOpen: (note: GmHelperNote) => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const single = notes.length === 1 ? notes[0] : null;
  const name = single?.name ?? t`${notes.length} GM notes`;
  const activate = (note: GmHelperNote) => {
    setOpen(false);
    onOpen(note);
  };
  const marker = (
    <Button
      data-gm-helper={single?.id ?? 'group'}
      aria-label={single ? t`Open GM note: ${single.name}` : name}
      type='button'
      className='group/scroll absolute top-0 right-0 z-30 rounded-[35%_12%] border-2 border-amber-950 bg-amber-200 p-0 text-amber-950 shadow-[0_2px_8px_#0009] ring-2 ring-amber-50/90 hover:bg-amber-100 focus-visible:ring-amber-400 [&_svg]:size-[60%] [&>div]:size-full [&>div]:justify-center'
      style={{
        width: Math.min(44, Math.max(24, cellSize * 0.5)),
        height: Math.min(44, Math.max(24, cellSize * 0.5)),
        transform: 'scale(var(--map-overlay-scale, 1)) translate(20%, -20%)',
        transformOrigin: 'top right',
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (single) activate(single);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      title={name}>
      <ScrollText />
      <span className='pointer-events-none absolute top-full right-0 mt-2 hidden max-w-48 truncate rounded border border-amber-950 bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950 shadow-md group-hover/scroll:block group-focus-visible/scroll:block'>
        {name}
      </span>
      {!single && (
        <span className='absolute -top-2 -right-2 grid size-4 place-items-center rounded-full bg-folio-ink text-[9px] text-folio-paper'>
          {notes.length}
        </span>
      )}
    </Button>
  );
  if (single) return marker;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{marker}</PopoverTrigger>
      <PopoverContent
        data-gm-helper='group'
        align='start'
        className='grid max-h-72 gap-1 overflow-y-auto rounded-[12px_3px] border-folio-rule bg-folio-paper p-2 text-folio-ink'
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}>
        <p className='px-2 pb-1 text-xs font-semibold text-folio-muted'>{t`GM notes`}</p>
        {notes.map((note) => (
          <Button
            key={note.id}
            className='justify-start text-left'
            variant='ghost'
            onClick={() => activate(note)}>
            <ScrollText aria-hidden='true' className='size-4 shrink-0' />
            <span className='truncate'>{note.name}</span>
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
