export const tokenTypePanelClasses = [
  'from-card via-card to-card',
  'data-[token-type=character]:border-token-character/70 data-[token-type=character]:from-token-character/15',
  'data-[token-type=npc]:border-token-npc/70 data-[token-type=npc]:from-token-npc/15',
  'data-[token-type=monster]:border-token-monster/70 data-[token-type=monster]:from-token-monster/15',
  'data-[token-type=neutral]:border-token-neutral/70 data-[token-type=neutral]:from-token-neutral/15',
].join(' ');

export const tokenTypeHoverBorderClasses = [
  'data-[token-type=character]:hover:border-token-character/70',
  'data-[token-type=npc]:hover:border-token-npc/70',
  'data-[token-type=monster]:hover:border-token-monster/70',
  'data-[token-type=neutral]:hover:border-token-neutral/70',
].join(' ');

export const tokenTypeBadgeClasses = [
  'data-[token-type=character]:border-token-character/40 data-[token-type=character]:bg-token-character/15 data-[token-type=character]:text-token-character-foreground',
  'data-[token-type=npc]:border-token-npc/40 data-[token-type=npc]:bg-token-npc/15 data-[token-type=npc]:text-token-npc-foreground',
  'data-[token-type=monster]:border-token-monster/40 data-[token-type=monster]:bg-token-monster/15 data-[token-type=monster]:text-token-monster-foreground',
  'data-[token-type=neutral]:border-token-neutral/40 data-[token-type=neutral]:bg-token-neutral/15 data-[token-type=neutral]:text-token-neutral-foreground',
].join(' ');

export const tokenTypeSelectedClasses = [
  'data-[token-type=character]:border-token-character/70 data-[token-type=character]:bg-token-character/15 data-[token-type=character]:text-token-character-foreground',
  'data-[token-type=npc]:border-token-npc/70 data-[token-type=npc]:bg-token-npc/15 data-[token-type=npc]:text-token-npc-foreground',
  'data-[token-type=monster]:border-token-monster/70 data-[token-type=monster]:bg-token-monster/15 data-[token-type=monster]:text-token-monster-foreground',
  'data-[token-type=neutral]:border-token-neutral/70 data-[token-type=neutral]:bg-token-neutral/15 data-[token-type=neutral]:text-token-neutral-foreground',
].join(' ');

export const tokenTypeEditorSurfaceClasses = [
  'data-[token-type=character]:border-token-character/45 data-[token-type=character]:from-token-character/10',
  'data-[token-type=npc]:border-token-npc/45 data-[token-type=npc]:from-token-npc/10',
  'data-[token-type=monster]:border-token-monster/45 data-[token-type=monster]:from-token-monster/10',
  'data-[token-type=neutral]:border-token-neutral/45 data-[token-type=neutral]:from-token-neutral/10',
].join(' ');

export const tokenTypeEditorAccentClasses = [
  'data-[token-type=character]:border-token-character/50 data-[token-type=character]:bg-token-character/15 data-[token-type=character]:text-token-character-foreground',
  'data-[token-type=npc]:border-token-npc/50 data-[token-type=npc]:bg-token-npc/15 data-[token-type=npc]:text-token-npc-foreground',
  'data-[token-type=monster]:border-token-monster/50 data-[token-type=monster]:bg-token-monster/15 data-[token-type=monster]:text-token-monster-foreground',
  'data-[token-type=neutral]:border-token-neutral/50 data-[token-type=neutral]:bg-token-neutral/15 data-[token-type=neutral]:text-token-neutral-foreground',
].join(' ');

export const tokenTypeEditorRailClasses = [
  'data-[token-type=character]:bg-token-character',
  'data-[token-type=npc]:bg-token-npc',
  'data-[token-type=monster]:bg-token-monster',
  'data-[token-type=neutral]:bg-token-neutral',
].join(' ');

export const tokenTypeAccentClasses = [
  'data-[token-type=character]:[--folio-accent:var(--token-character)]',
  'data-[token-type=npc]:[--folio-accent:var(--token-npc)]',
  'data-[token-type=monster]:[--folio-accent:var(--token-monster)]',
  'data-[token-type=neutral]:[--folio-accent:var(--token-neutral)]',
].join(' ');
