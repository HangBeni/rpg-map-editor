import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';

import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import {
  calculateBuildRegion,
  formatNumber,
  formatBuildArea,
  computeBom,
} from '@/utils/bill-of-materials';

export type BuildRegionGroup = {
  key: string;
  code: string;
  region: BuildRegion;
  regions: BuildRegion[];
};

/** Positions and names do not affect whether two regions need the same build. */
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
