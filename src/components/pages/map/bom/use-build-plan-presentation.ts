import { useLingui } from '@lingui/react/macro';
import { useMemo } from 'react';

import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import {
  calculateBuildRegion,
  computeBom,
  formatNumber,
  getBomLineDimensions,
  getOverlappingBuildRegions,
  getPartLabel,
  getRegionNames,
  getRegionSize,
  getRegionWarnings,
  getShapeLabel,
  type BomLine,
  type Plan,
} from '@/utils/bill-of-materials';
import { withModelPlacements } from '@/utils/build-region-groups';

export function useBuildPlanPresentation(
  plan: Plan,
  suggestions: BuildRegion[]
) {
  const { i18n } = useLingui();
  const allRegions = useMemo(
    () => [...plan.regions, ...suggestions],
    [plan.regions, suggestions]
  );
  const regionNames = useMemo(
    () => getRegionNames(allRegions, i18n),
    [allRegions, i18n]
  );
  const overlapping = useMemo(
    () => getOverlappingBuildRegions(plan.regions),
    [plan.regions]
  );
  const measurements = useMemo(
    () =>
      new Map(
        allRegions.map((candidate) => [
          candidate.id,
          calculateBuildRegion(candidate, plan.scale),
        ])
      ),
    [allRegions, plan.scale]
  );
  const regionBom = useMemo(() => computeBom(plan.regions), [plan.regions]);
  const bom = useMemo(
    () => withModelPlacements(regionBom, plan.pieces),
    [regionBom, plan.pieces]
  );
  const regionsById = useMemo(
    () => new Map(allRegions.map((item) => [item.id, item])),
    [allRegions]
  );
  const partsByRegion = useMemo(
    () =>
      new Map(
        bom.lines.flatMap((line) =>
          line.sources.map(
            (source) =>
              [source.regionId, { line, quantity: source.quantity }] as const
          )
        )
      ),
    [bom.lines]
  );
  const mapLabels = useMemo(
    () =>
      new Map(
        [...regionNames].map(([id, label]) => [
          id,
          partsByRegion.has(id)
            ? `${partsByRegion.get(id)!.line.code} · ${label}`
            : label,
        ])
      ),
    [regionNames, partsByRegion]
  );
  const scale =
    plan.scale !== null && Number.isFinite(plan.scale) && plan.scale > 0
      ? plan.scale
      : null;
  const format = (value: number) => formatNumber(value, i18n);
  const shapeLabel = (shape: BuildRegion['shape']) =>
    getShapeLabel(shape, i18n);
  const partLabel = (shape: BuildRegion['shape']) => getPartLabel(shape, i18n);
  const dimensions = (line: BomLine) => getBomLineDimensions(line, scale, i18n);
  const regionSize = (candidate: BuildRegion) =>
    getRegionSize(candidate, measurements.get(candidate.id)!, scale, i18n);
  const warnings = (candidate: BuildRegion) =>
    getRegionWarnings(
      candidate,
      {
        cells: measurements.get(candidate.id)!.cells,
        overlapping: overlapping.has(candidate.id),
      },
      i18n
    );
  const reviewList = allRegions.filter((item) => item.disposition === 'review');
  const regionList = allRegions.filter((item) => item.disposition !== 'review');
  const attentionCount = allRegions.filter((item) => !!warnings(item)).length;
  return {
    allRegions,
    regionNames,
    overlapping,
    measurements,
    bom,
    regionsById,
    partsByRegion,
    mapLabels,
    scale,
    format,
    shapeLabel,
    partLabel,
    dimensions,
    regionSize,
    warnings,
    reviewList,
    regionList,
    attentionCount,
  };
}

export type BuildPlanPresentation = ReturnType<typeof useBuildPlanPresentation>;
