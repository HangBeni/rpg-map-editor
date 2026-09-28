import type { ComplexTileLayer } from '@/db/schemas/tile-definition/validation';

export function getComplexTileBounds(layers: ComplexTileLayer[]) {
  if (!layers.length) return { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.min(...layers.map((layer) => layer.x));
  const y = Math.min(...layers.map((layer) => layer.y));
  return {
    x,
    y,
    width: Math.max(...layers.map((layer) => layer.x + layer.width)) - x,
    height: Math.max(...layers.map((layer) => layer.y + layer.height)) - y,
  };
}
