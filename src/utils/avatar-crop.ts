export type ImageSize = { width: number; height: number };

// x and y move the image relative to the frame, in rotated source pixels.
export const initialPortrait = { x: 0, y: 0, zoom: 100, rotation: 0 };
type Portrait = typeof initialPortrait;

export function rotatePortrait(
  { x, y, zoom, rotation }: Portrait,
  turn: -1 | 1
) {
  return {
    x: -turn * y,
    y: turn * x,
    zoom,
    rotation: (rotation + turn * 90 + 360) % 360,
  };
}

export function portraitFrame(image: ImageSize, edit: Portrait) {
  const sideways = edit.rotation % 180 !== 0;
  const width = sideways ? image.height : image.width;
  const height = sideways ? image.width : image.height;
  const size = Math.max(
    1,
    Math.round((Math.min(width, height) * 100) / edit.zoom)
  );
  const bound = (offset: number, span: number) => {
    const limit = (span - size) / 2;
    return Math.max(-limit, Math.min(limit, offset));
  };
  const x = bound(edit.x, width);
  const y = bound(edit.y, height);
  const crop = {
    left: Math.round((width - size) / 2 - x),
    top: Math.round((height - size) / 2 - y),
    width: size,
    height: size,
  };
  return { x, y, crop };
}
