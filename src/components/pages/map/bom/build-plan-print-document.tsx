import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import appCss from '@/styles/index.css?url';
import {
  formatNumber,
  getShapeLabel,
  formatBuildLength,
} from '@/utils/bill-of-materials';
import {
  getBuildRegionDimensions,
  type BuildRegionGroup,
} from '@/utils/build-region-groups';

import {
  BuildPieceIllustration,
  BuildPlacementGuide,
} from './build-piece-illustration';

const REGIONS_PER_PAGE = 8;

type PrintDocumentProps = {
  name: string;
  map: Pick<MapWithChunks, 'minX' | 'minY' | 'width' | 'height'>;
  groups: BuildRegionGroup[];
  scale: number | null;
  i18n: I18n;
};

export function BuildPlanPrintDocument({
  name,
  map,
  groups,
  scale,
  i18n,
}: PrintDocumentProps) {
  const pages = Array.from(
    { length: Math.max(1, Math.ceil(groups.length / REGIONS_PER_PAGE)) },
    (_, index) =>
      groups.slice(index * REGIONS_PER_PAGE, (index + 1) * REGIONS_PER_PAGE)
  );
  const regions = groups.flatMap((group) => group.regions);
  const regionCodes = new Map(
    groups.flatMap((group) =>
      group.regions.map((region) => [region.id, group.code] as const)
    )
  );
  const dimension = (value: number) =>
    scale === null
      ? `${formatNumber(value, i18n)} ${i18n.t(msg`cells`)}`
      : formatBuildLength(value * scale, i18n);
  const title = `${name} — ${i18n.t(msg`Bill of materials`)}`;
  return (
    <html lang={i18n.locale} className='bom-print'>
      <head>
        <meta charSet='utf-8' />
        <title>{title}</title>
        <link rel='stylesheet' href={appCss} />
      </head>
      <body>
        <RegionSheet name={name} groups={pages[0]!} scale={scale} i18n={i18n} />
        <section className='sheet'>
          <h1>
            {name} — {i18n.t(msg`Map placement guide`)}
          </h1>
          <p>{i18n.t(msg`Codes identify region outlines.`)}</p>
          <p>
            {i18n.t(msg`Width`)}: {dimension(map.width)} · {i18n.t(msg`Height`)}
            : {dimension(map.height)}
          </p>
          <p className='note'>{i18n.t(msg`Not to scale.`)}</p>
          <BuildPlacementGuide
            map={map}
            regions={regions}
            partCodes={regionCodes}
            label={i18n.t(msg`Map placement guide`)}
            widthLabel={dimension(map.width)}
            heightLabel={dimension(map.height)}
            gridLabel={(step) => i18n.t(msg`Grid spacing: ${dimension(step)}`)}
          />
        </section>
        {pages.slice(1).map((page, index) => (
          <RegionSheet
            key={index}
            name={name}
            groups={page}
            scale={scale}
            i18n={i18n}
          />
        ))}
      </body>
    </html>
  );
}

function RegionSheet({
  name,
  groups,
  scale,
  i18n,
}: Pick<PrintDocumentProps, 'name' | 'groups' | 'scale' | 'i18n'>) {
  return (
    <section className='sheet'>
      <h1>
        {name} — {i18n.t(msg`Bill of materials`)}
      </h1>
      <p className='note'>
        {i18n.t(msg`Matching regions grouped. Quantity = regions.`)}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope='col'>{i18n.t(msg`Regions`)}</TableHead>
            <TableHead scope='col'>{i18n.t(msg`Dimensions`)}</TableHead>
            <TableHead scope='col'>{i18n.t(msg`Quantity`)}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <TableRow key={group.key}>
              <TableCell>
                <div className='piece'>
                  <BuildPieceIllustration
                    region={group.region}
                    scale={scale}
                    label={getShapeLabel(group.region.shape, i18n)}
                  />
                  <div>
                    <strong>{group.code}</strong>
                    <div>{getShapeLabel(group.region.shape, i18n)}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                {getBuildRegionDimensions(group.region, scale, i18n).map(
                  (text) => (
                    <div key={text}>{text}</div>
                  )
                )}
              </TableCell>
              <TableCell className='quantity'>
                × {formatNumber(group.regions.length, i18n)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className='note'>{i18n.t(msg`Placement guide: page 2.`)}</p>
      {scale === null && (
        <p className='note'>{i18n.t(msg`No scale. Dimensions in cells.`)}</p>
      )}
    </section>
  );
}
