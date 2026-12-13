import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

import type { MapListItem, MapWithChunks } from '@/db/schemas/map/validation';
import type { TokenInstance } from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { getTileCells, getTileTextColor } from '@/utils/tile-data';
import {
  getPlacedTokenName,
  getPlacedTokenType,
  getTokenGridSize,
  materializePlacedToken,
} from '@/utils/token-instance';
import { iconPresets } from '@/utils/token-template';

const WIDTH = 300;
const HEIGHT = 200;
const ZOOM = 1.5;

// Keep a blank map identifiable as cards move between searches and pages.
function emptyMapStyle(id: string) {
  const styles = [
    'bg-[#194149] [--stamp:0%]',
    'bg-[#4b2f48] [--stamp:50%]',
    'bg-[#29365c] [--stamp:100%]',
  ];
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return styles[(hash >>> 0) % styles.length];
}

type PreviewData = {
  map: MapWithChunks;
  tokens: TokenInstance[];
  templates: TokenTemplateWithAsset[];
};

function loadImage(url: string, signal: AbortSignal) {
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    if (signal.aborted) return resolve(undefined);
    const image = new Image();
    const finish = (loaded?: HTMLImageElement) => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener('abort', abort);
      resolve(loaded);
    };
    const abort = () => {
      image.src = '';
      finish();
    };
    image.onload = () => finish(image);
    image.onerror = () => finish();
    signal.addEventListener('abort', abort, { once: true });
    image.src = url;
  });
}

async function drawPreview(
  canvas: HTMLCanvasElement,
  { map, tokens, templates }: PreviewData,
  signal: AbortSignal,
  width: number,
  height: number,
  dpr: number
) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const scale = Math.min(width / map.width, height / map.height) * ZOOM;
  const cellsByPosition = new Map<
    string,
    ReturnType<typeof getTileCells>[number]
  >();
  for (const cell of getTileCells(map, '')) {
    const key = `${cell.x}:${cell.y}`;
    if (!cellsByPosition.has(key) || cell.layer === 'terrain')
      cellsByPosition.set(key, cell);
  }
  const templatesById = new Map(
    templates.map((template) => [template.id, template])
  );
  const placedTokens = tokens
    .map((token) =>
      materializePlacedToken(token, templatesById.get(token.templateId))
    )
    .sort(
      (first, second) =>
        getTokenGridSize(second.metadata) - getTokenGridSize(first.metadata)
    );
  const styles = getComputedStyle(canvas);

  const paint = (images: Map<string, HTMLImageElement>) => {
    context.resetTransform();
    context.scale(dpr, dpr);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#080c10';
    context.fillRect(0, 0, width, height);
    context.save();
    context.translate(
      (width - map.width * scale) / 2,
      (height - map.height * scale) / 2
    );
    context.scale(scale, scale);
    context.translate(-map.minX, -map.minY);
    context.beginPath();
    context.rect(map.minX, map.minY, map.width, map.height);
    context.clip();
    context.fillStyle = '#10181f';
    context.fillRect(map.minX, map.minY, map.width, map.height);
    const background = map.backgroundUrl
      ? images.get(map.backgroundUrl)
      : undefined;
    if (background)
      context.drawImage(
        background,
        map.backgroundX,
        map.backgroundY,
        map.backgroundWidth,
        map.backgroundHeight
      );

    context.save();
    context.globalAlpha = 0.3;
    for (const cell of cellsByPosition.values()) {
      if (
        cell.x < map.minX ||
        cell.y < map.minY ||
        cell.x >= map.minX + map.width ||
        cell.y >= map.minY + map.height
      )
        continue;
      const url = cell.assetId ? map.tileAssetUrls?.[cell.assetId] : undefined;
      const image = url ? images.get(url) : undefined;
      if (image) {
        const region = cell.region;
        const cropSize = Math.min(image.naturalWidth, image.naturalHeight);
        context.save();
        context.translate(cell.x + 0.5, cell.y + 0.5);
        context.rotate(((cell.rotation ?? 0) * Math.PI) / 180);
        context.drawImage(
          image,
          region
            ? (region.x * image.naturalWidth) / region.width
            : (image.naturalWidth - cropSize) / 2,
          region
            ? (region.y * image.naturalHeight) / region.height
            : (image.naturalHeight - cropSize) / 2,
          region ? image.naturalWidth / region.width : cropSize,
          region ? image.naturalHeight / region.height : cropSize,
          -0.5,
          -0.5,
          1,
          1
        );
        context.restore();
      } else if (cell.character || cell.assetId) {
        context.fillStyle = cell.color;
        context.fillRect(cell.x, cell.y, 1, 1);
      }
      if (!image && scale >= 8) {
        context.font = '0.55px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = cell.character
          ? getTileTextColor(cell.color)
          : cell.color;
        context.fillText(
          cell.character ?? cell.label,
          cell.x + 0.5,
          cell.y + 0.5,
          0.9
        );
      }
    }

    context.restore();
    if (scale >= 8) {
      context.beginPath();
      for (let x = map.minX; x <= map.minX + map.width; x++) {
        context.moveTo(x, map.minY);
        context.lineTo(x, map.minY + map.height);
      }
      for (let y = map.minY; y <= map.minY + map.height; y++) {
        context.moveTo(map.minX, y);
        context.lineTo(map.minX + map.width, y);
      }
      context.strokeStyle = '#64748b30';
      context.lineWidth = 1 / scale;
      context.stroke();
    }

    context.save();
    context.globalAlpha = 0.3;
    for (const token of placedTokens) {
      const size = getTokenGridSize(token.metadata);
      const radius = (size - 0.2) / 2;
      context.save();
      context.translate(token.posX + size / 2, token.posY + size / 2);
      context.rotate((token.rotation * Math.PI) / 180);
      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.fillStyle = '#09090b';
      context.fill();
      context.strokeStyle =
        styles
          .getPropertyValue(`--token-${getPlacedTokenType(token)}`)
          .trim() || '#94a3b8';
      context.lineWidth = 1.5 / scale;
      context.stroke();
      context.clip();
      const image = token.template.iconAsset?.url
        ? images.get(token.template.iconAsset.url)
        : undefined;
      if (image) {
        const imageScale =
          (radius * 2) / Math.max(image.naturalWidth, image.naturalHeight);
        context.drawImage(
          image,
          (-image.naturalWidth * imageScale) / 2,
          (-image.naturalHeight * imageScale) / 2,
          image.naturalWidth * imageScale,
          image.naturalHeight * imageScale
        );
      } else {
        const preset = iconPresets.find(
          (preset) => preset.id === token.metadata.iconPreset
        );
        context.fillStyle = '#f8fafc';
        context.font = `${size * 0.3}px sans-serif`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(
          preset?.value ??
            (getPlacedTokenName(token).trim().slice(0, 1) || '?'),
          0,
          0
        );
      }
      context.restore();
    }
    context.restore();
  };

  paint(new Map());
  const urls = new Set([
    ...(map.backgroundUrl ? [map.backgroundUrl] : []),
    ...Object.values(map.tileAssetUrls ?? {}),
    ...templates.flatMap((template) =>
      template.iconAsset?.url ? [template.iconAsset.url] : []
    ),
  ]);
  const images = new Map<string, HTMLImageElement>();
  await Promise.all(
    [...urls].map(async (url) => {
      const image = await loadImage(url, signal);
      if (image) images.set(url, image);
    })
  );
  if (!signal.aborted) paint(images);
}

export function MapPreview({
  map,
  className,
  lazy = true,
  width = WIDTH,
  height = HEIGHT,
}: {
  map: Pick<MapListItem, 'id' | 'name' | 'updatedAt'>;
  className?: string;
  lazy?: boolean;
  width?: number;
  height?: number;
}) {
  const { t } = useLingui();
  const { auth, trpcClient } = useRouteContext({ from: '/_protected' });
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!lazy) return;
    const container = containerRef.current;
    if (!container) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [lazy]);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const preview = useQuery({
    queryKey: ['map-preview', auth?.user.id, map.id, map.updatedAt.getTime()],
    enabled: !lazy || visible,
    placeholderData: undefined,
    queryFn: async ({ signal }): Promise<PreviewData> => {
      const [mapData, tokens, templates] = await Promise.all([
        trpcClient.map.getMapById.query(
          { id: map.id, includeChunks: true, forPreview: true },
          { signal }
        ),
        trpcClient.token.listForMap.query(
          { mapId: map.id, forPreview: true },
          { signal }
        ),
        trpcClient.tokenTemplate.listReferencedByMap.query(
          { mapId: map.id, forPreview: true },
          { signal }
        ),
      ]);
      if (!mapData) throw new Error('Map unavailable');
      return { map: mapData, tokens, templates };
    },
  });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !preview.data) return;
    if (size.width <= 0 || size.height <= 0) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    const controller = new AbortController();
    void drawPreview(
      canvas,
      preview.data,
      controller.signal,
      size.width,
      size.height,
      dpr
    );
    return () => controller.abort();
  }, [preview.data, size]);

  const emptyMap =
    preview.isSuccess &&
    preview.data.map.kind === 'saved' &&
    !preview.data.map.backgroundUrl &&
    !preview.data.tokens.length &&
    preview.data.map.chunks.every((chunk) => !Object.keys(chunk.tiles).length);

  return (
    <div
      ref={containerRef}
      style={{ aspectRatio: `${width} / ${height}` }}
      className={cn(
        'pointer-events-none relative mb-4 overflow-hidden rounded-md border border-border/40 bg-[#080c10]',
        className
      )}>
      {emptyMap ? (
        <div
          className={cn(
            'empty-map-paper flex size-full flex-col items-center justify-center gap-2 text-sm text-[#fff4db]',
            emptyMapStyle(map.id)
          )}>
          {t`No tiles yet.`}
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          role='img'
          aria-label={t`Preview of ${map.name}`}
          className='size-full'
        />
      )}
      {(preview.isPending || preview.isError) && (
        <span
          aria-hidden='true'
          className='absolute inset-0 flex items-center justify-center text-xs text-[#ddd5bd]'>
          {preview.isError ? t`Preview unavailable` : t`Loading preview…`}
        </span>
      )}
    </div>
  );
}
