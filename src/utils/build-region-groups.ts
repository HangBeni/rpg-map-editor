import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';

import type {
  BuildPiece,
  BuildRegion,
} from '@/db/schemas/map-build-plan/validation';
import {
  calculateBuildRegion,
  formatNumber,
  formatBuildArea,
  computeBom,
} from '@/utils/bill-of-materials';

// Group by footprint size while keeping each placement's orientation for the guide.
export function groupModelPlacements(pieces: BuildPiece[]) {
  const groups = new Map<
    string,
    { code: string; piece: BuildPiece; placements: BuildPiece[] }
  >();
  for (const piece of pieces) {
    const { assetId, width, length, scale, fillsX, fillsY } = piece;
    const key = JSON.stringify([
      assetId,
      Math.min(width, length),
      Math.max(width, length),
      scale,
      fillsX,
      fillsY,
    ]);
    const existing = groups.get(key);
    if (existing) existing.placements.push(piece);
    else
      groups.set(key, {
        code: `M${groups.size + 1}`,
        piece,
        placements: [piece],
      });
  }
  return [...groups.values()];
}

export type ModelPlacementGroup = ReturnType<
  typeof groupModelPlacements
>[number];

export function withModelPlacements(
  regionBom: ReturnType<typeof computeBom>,
  pieces: BuildPiece[]
) {
  return {
    ...regionBom,
    parts: regionBom.parts + pieces.length,
    models: groupModelPlacements(pieces),
  };
}

export function getModelDimensions(
  piece: BuildPiece,
  scale: number | null,
  i18n: I18n
) {
  return scale === null
    ? `${piece.width} × ${piece.length} ${i18n.t(msg`cells`)}`
    : `${formatNumber((piece.width * scale) / 10, i18n)} × ${formatNumber((piece.length * scale) / 10, i18n)} cm`;
}

export function getModelTextRows(
  models: ModelPlacementGroup[],
  scale: number | null,
  i18n: I18n
) {
  return models.map(({ code, piece, placements }) =>
    [
      code,
      piece.name.replace(/[\t\r\n]+/g, ' '),
      getModelDimensions(piece, scale, i18n),
      formatNumber(piece.scale, i18n),
      placements.length,
    ].join('\t')
  );
}

export type BuildRegionGroup = {
  key: string;
  code: string;
  region: BuildRegion;
  regions: BuildRegion[];
};

export function groupBuildRegions(regions: BuildRegion[]): BuildRegionGroup[] {
  const byId = new Map(regions.map((region) => [region.id, region]));
  return computeBom(regions)
    .lines.map((line) => ({
      key: line.key,
      code: line.code,
      region: byId.get(line.sources[0]!.regionId)!,
      regions: line.sources.map((source) => byId.get(source.regionId)!),
    }))
    .sort(
      (a, b) =>
        a.region.width - b.region.width ||
        a.region.length - b.region.length ||
        (a.region.height ?? 0) - (b.region.height ?? 0) ||
        a.key.localeCompare(b.key)
    )
    .map((group, index) => ({ ...group, code: `R${index + 1}` }));
}

export function getBuildRegionDimensions(
  region: BuildRegion,
  scale: number | null,
  i18n: I18n
) {
  const measurement = calculateBuildRegion(region, scale);
  const format = (value: number) => formatNumber(value, i18n);
  const dimensions = [
    scale === null
      ? `${region.width} × ${region.length} ${i18n.t(msg`cells`)}`
      : `${format((region.width * scale) / 10)} × ${format((region.length * scale) / 10)} cm`,
  ];
  if (region.shape === 'box')
    dimensions.push(
      region.height === null
        ? i18n.t(msg`Height not set`)
        : i18n.t(msg`Height: ${format(region.height / 10)} cm`)
    );
  if (region.shape === 'area') {
    dimensions.push(
      measurement.area === null
        ? `${format(measurement.cells)} ${i18n.t(msg`cells`)}²`
        : formatBuildArea(measurement.area, i18n)
    );
    dimensions.push(
      `${format(measurement.boundary ?? 0)} ${i18n.t(msg`boundary edges`)}`
    );
  }
  if (region.shape === 'outline')
    dimensions.push(
      scale === null
        ? i18n.t(msg`Perimeter: ${measurement.perimeter} cell edges`)
        : i18n.t(
            msg`Perimeter: ${format((measurement.perimeter * scale) / 10)} cm`
          )
    );
  return dimensions;
}
