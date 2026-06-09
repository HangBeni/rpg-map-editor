import type { StandardSchemaV1Issue } from '@tanstack/react-form';

import type { SheetSection } from '@/utils/token-template';

export type FormErrorMap = Record<string, StandardSchemaV1Issue[]>;

const sectionErrorBasePaths: Record<SheetSection, string> = {
  abilities: 'metadata.abilities',
  customGroups: 'metadata.customGroups',
  extras: 'metadata.extras',
  inventory: 'metadata.inventory',
};

export function hasSectionError(
  errors: FormErrorMap | undefined,
  section: SheetSection
) {
  const basePath = sectionErrorBasePaths[section];
  return Object.keys(errors ?? {}).some(
    (path) =>
      path === basePath ||
      path.startsWith(`${basePath}.`) ||
      path.startsWith(`${basePath}[`)
  );
}
