import {
  Boxes,
  Leaf,
  type LucideIcon,
  MoreHorizontal,
  Package,
  Skull,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { ulid } from 'ulidx';

import type {
  TokenTemplateAbility,
  TokenTemplateCustomGroup,
  TokenTemplateCustomGroupItem,
  TokenTemplateInventoryItem,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';

export type SheetSection =
  | 'inventory'
  | 'abilities'
  | 'customGroups'
  | 'extras';

export const typeOptions = [
  {
    value: 'character',
    icon: Swords,
  },
  {
    value: 'npc',
    icon: Users,
  },
  {
    value: 'monster',
    icon: Skull,
  },
  {
    value: 'neutral',
    icon: Leaf,
  },
] satisfies {
  value: TokenTemplateType;
  icon: LucideIcon;
}[];

const defaultTypeOption = typeOptions[0] as (typeof typeOptions)[number];

export const iconPresets = [
  { id: 'swords', value: '⚔️' },
  { id: 'mage', value: '🧙' },
  { id: 'dagger', value: '🗡️' },
  { id: 'heart', value: '💚' },
  { id: 'bow', value: '🏹' },
  { id: 'demon', value: '👹' },
  { id: 'dragon', value: '🐉' },
  { id: 'skull', value: '💀' },
  { id: 'wolf', value: '🐺' },
  { id: 'fire', value: '🔥' },
  { id: 'ghost', value: '👻' },
  { id: 'coin', value: '🪙' },
  { id: 'shield', value: '🛡️' },
  { id: 'herb', value: '🌿' },
  { id: 'storm', value: '⛈️' },
  { id: 'castle', value: '🏰' },
] as const;

export const sectionOptions = [
  { value: 'inventory', icon: Package },
  { value: 'abilities', icon: Sparkles },
  { value: 'customGroups', icon: Boxes },
  { value: 'extras', icon: MoreHorizontal },
] satisfies {
  value: SheetSection;
  icon: LucideIcon;
}[];

export function getTypeOption(type: TokenTemplateType) {
  return (
    typeOptions.find((option) => option.value === type) ?? defaultTypeOption
  );
}

export function createInventoryItem(order: number): TokenTemplateInventoryItem {
  return {
    id: ulid(),
    name: '',
    quantity: 1,
    notes: '',
    order,
  };
}

export function createAbility(order: number): TokenTemplateAbility {
  return {
    id: ulid(),
    name: '',
    description: '',
    bonus: '',
    order,
  };
}

export function createCustomGroup(order: number): TokenTemplateCustomGroup {
  return {
    id: ulid(),
    name: '',
    items: [],
    order,
  };
}

export function createCustomGroupItem(
  order: number
): TokenTemplateCustomGroupItem {
  return {
    id: ulid(),
    key: '',
    value: '',
    order,
    exclude: false,
  };
}
