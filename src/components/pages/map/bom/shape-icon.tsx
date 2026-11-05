import { Box, Grid3x3, Square, Spline } from 'lucide-react';

import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';

const shapeIcons = {
  box: Box,
  flat: Square,
  outline: Spline,
  area: Grid3x3,
} as const;

export function ShapeIcon({
  shape,
  className,
}: {
  shape: BuildRegion['shape'];
  className?: string;
}) {
  const Icon = shapeIcons[shape];
  return <Icon className={className} />;
}
