import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

interface RotationGesture {
  currentRotation: number;
  lastPointerAngle: number;
  pointerId: number;
  target: HTMLButtonElement;
}

interface UseTokenRotationOptions {
  enabled: boolean;
  onCancelChange: (cancel: (() => void) | null) => void;
  onRotate: (rotation: number) => void;
  rotation: number;
}

function normalizeRotation(rotation: number) {
  return ((Math.round(rotation) % 360) + 360) % 360;
}

function getPointerAngle(
  target: HTMLButtonElement,
  event: ReactPointerEvent<HTMLButtonElement>
) {
  const bounds = target.getBoundingClientRect();
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  return (
    (Math.atan2(event.clientY - centerY, event.clientX - centerX) * 180) /
    Math.PI
  );
}

function getAngleDelta(current: number, previous: number) {
  return ((current - previous + 540) % 360) - 180;
}

export function useTokenRotation({
  enabled,
  onCancelChange,
  onRotate,
  rotation,
}: UseTokenRotationOptions) {
  const gestureRef = useRef<RotationGesture | null>(null);
  const [isRotating, setIsRotating] = useState(false);
  const [previewRotation, setPreviewRotation] = useState(
    normalizeRotation(rotation)
  );

  useEffect(() => {
    if (!gestureRef.current) {
      setPreviewRotation(normalizeRotation(rotation));
    }
  }, [rotation]);

  useEffect(
    () => () => {
      if (gestureRef.current) onCancelChange(null);
    },
    [onCancelChange]
  );

  const finishRotation = (commit: boolean) => {
    const gesture = gestureRef.current;
    if (!gesture) return;

    gestureRef.current = null;
    if (gesture.target.hasPointerCapture(gesture.pointerId)) {
      gesture.target.releasePointerCapture(gesture.pointerId);
    }
    setIsRotating(false);
    onCancelChange(null);

    if (!commit) {
      setPreviewRotation(normalizeRotation(rotation));
      return;
    }

    if (gesture.currentRotation !== normalizeRotation(rotation)) {
      onRotate(gesture.currentRotation);
    }
  };

  const onPointerDownCapture = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (!enabled || event.button !== 2) return;

    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    gestureRef.current = {
      currentRotation: normalizeRotation(rotation),
      lastPointerAngle: getPointerAngle(target, event),
      pointerId: event.pointerId,
      target,
    };
    onCancelChange(() => finishRotation(false));
    setIsRotating(true);
  };

  const onPointerMoveCapture = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();
    const pointerAngle = getPointerAngle(gesture.target, event);
    gesture.currentRotation = normalizeRotation(
      gesture.currentRotation +
        getAngleDelta(pointerAngle, gesture.lastPointerAngle)
    );
    gesture.lastPointerAngle = pointerAngle;
    setPreviewRotation(gesture.currentRotation);
  };

  const onPointerUpCapture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (gestureRef.current?.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();
    finishRotation(true);
  };

  const onPointerCancelCapture = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (gestureRef.current?.pointerId === event.pointerId) {
      finishRotation(false);
    }
  };

  return {
    isRotating,
    onContextMenu: (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (enabled) event.preventDefault();
    },
    onPointerCancelCapture,
    onPointerDownCapture,
    onPointerMoveCapture,
    onPointerUpCapture,
    previewRotation,
  };
}
