import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { z } from 'zod';

import { auth } from '@/auth';
import { BuildPlanPrintDocument } from '@/components/pages/map/bom/build-plan-print-document';
import { db } from '@/db';
import { hasMapWriteAccess } from '@/db/access';
import { map as mapTable } from '@/db/schema';
import {
  buildPieceSchema,
  buildRegionSchema,
} from '@/db/schemas/map-build-plan/validation';
import {
  computeBom,
  formatNumber,
  getBomLineDimensions,
  getPartLabel,
  getRegionNames,
} from '@/utils/bill-of-materials';
import {
  getModelTextRows,
  groupBuildRegions,
  withModelPlacements,
} from '@/utils/build-region-groups';
import { getI18n } from '@/utils/lingui/i18n.server';

const exportBuildPlanSchema = z.object({
  mapId: z.string().min(1),
  name: z.string().min(1).max(100),
  scale: z.number().positive().max(10000).nullable(),
  regions: z.array(buildRegionSchema).max(4000),
  pieces: z.array(buildPieceSchema).max(100).default([]),
  sparePercent: z.number().int().min(0).max(100),
});

export const exportBuildPlan = createServerFn({ method: 'POST' })
  .validator(exportBuildPlanSchema)
  .handler(async ({ data }) => {
    const request = getRequest();
    const i18n = getI18n(request);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      throw new Error(
        i18n.t(msg`You must be signed in to export the parts list`)
      );
    if (!(await hasMapWriteAccess(data.mapId, session.user.id)))
      throw new Error(i18n.t(msg`You do not have access to this map`));
    const [mapBounds] = await db
      .select({
        minX: mapTable.minX,
        minY: mapTable.minY,
        width: mapTable.width,
        height: mapTable.height,
      })
      .from(mapTable)
      .where(eq(mapTable.id, data.mapId));
    if (!mapBounds) throw new Error(i18n.t(msg`Map not found`));

    const bom = withModelPlacements(
      computeBom(data.regions, { sparePercent: data.sparePercent }),
      data.pieces
    );
    const regionNames = getRegionNames(data.regions, i18n);
    const format = (value: number) => formatNumber(value, i18n);

    const headers = [
      i18n.t(msg`Piece code`),
      i18n.t(msg`Part`),
      i18n.t(msg`Dimensions`),
      i18n.t(msg`Height (cm)`),
      i18n.t(msg`Quantity`),
      i18n.t(msg`Recommended to buy`),
      i18n.t(msg`Used in`),
    ];
    const rows = bom.lines.map((line) => {
      const size = getBomLineDimensions(line, data.scale, i18n);
      return [
        line.code,
        getPartLabel(line.shape, i18n),
        [data.scale === null ? size.cells : size.cm, size.area, size.perimeter]
          .filter((value) => !!value)
          .join(' / '),
        line.shape === 'box'
          ? line.height === null
            ? i18n.t(msg`Height not set`)
            : format(line.height / 10)
          : '',
        String(line.quantity),
        String(line.recommended),
        line.sources
          .map(
            (source) =>
              `${regionNames.get(source.regionId)}: ${source.quantity}`
          )
          .join('; '),
      ];
    });
    const reviewCount = data.regions.filter(
      (region) => region.disposition === 'review'
    ).length;
    const missingHeightCount = bom.lines.filter(
      (line) => line.shape === 'box' && line.height === null
    ).length;
    const textLines = [
      i18n.t(msg`Bill of materials`),
      data.name,
      i18n.t(msg`Total parts: ${bom.parts}`),
    ];
    if (reviewCount)
      textLines.push(
        i18n.t(msg`${reviewCount} regions awaiting review are not counted.`)
      );
    if (data.scale === null)
      textLines.push(i18n.t(msg`No scale. Dimensions in cells.`));
    if (missingHeightCount)
      textLines.push(
        i18n.t(msg`${missingHeightCount} part sizes need a height.`)
      );

    if (rows.length) {
      textLines.push(
        '',
        i18n.t(msg`Included regions`),
        i18n.t(msg`Spare allowance: ${data.sparePercent}%`),
        i18n.t(msg`Recommended to buy: ${bom.recommended}`),
        headers.join('\t'),
        ...rows.map((row) => row.join('\t'))
      );
    }
    if (bom.models.length) {
      textLines.push(
        '',
        i18n.t(msg`Models`),
        [
          i18n.t(msg`Piece code`),
          i18n.t(msg`Name`),
          i18n.t(msg`Dimensions`),
          i18n.t(msg`Scale`),
          i18n.t(msg`Quantity`),
        ].join('\t'),
        ...getModelTextRows(bom.models, data.scale, i18n)
      );
    }
    const text = textLines.join('\n');
    const html =
      '<!doctype html>' +
      renderToStaticMarkup(
        createElement(BuildPlanPrintDocument, {
          name: data.name,
          map: mapBounds,
          groups: groupBuildRegions(data.regions),
          models: bom.models,
          scale: data.scale,
          i18n,
        })
      );

    return { text, html };
  });
