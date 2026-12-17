export const MIN_PDF_SCALE = 0.5;
/**
 * Beyond this the page and its annotation layers grow to tens of thousands of CSS
 * pixels, and drawing on them crashes mobile browsers (GPU memory), even on flagships.
 */
export const MAX_PDF_SCALE = 6;
export const ZOOMED_EPSILON = 0.02;

export type Point = {
  x: number;
  y: number;
};

export type Pan = Point;

export type ViewportBounds = {
  pageWidth: number;
  pageHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  /**
   * Where the page's untransformed centre sits relative to the viewport centre. The
   * horizontal reader top-aligns the page, so this is not zero there.
   */
  layoutOffset?: Point;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampScale(scale: number): number {
  return clamp(scale, MIN_PDF_SCALE, MAX_PDF_SCALE);
}

export function touchDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function touchCenter(a: Point, b: Point): Point {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

/**
 * How strongly the finger spread drives the zoom: 1 follows the fingers exactly;
 * below 1 the zoom grows slower than the spread, which feels steadier on phones.
 */
export const PINCH_SENSITIVITY = 0.7;
/** Spread changes under this many pixels are treated as finger jitter, not zoom. */
export const PINCH_DEADZONE_PX = 8;

export function computePinchScale(
  initialScale: number,
  currentDistance: number,
  initialDistance: number,
  sensitivity: number = 1,
): number {
  if (initialDistance <= 0) {
    return clampScale(initialScale);
  }
  const ratio = currentDistance / initialDistance;
  return clampScale(initialScale * ratio ** sensitivity);
}

/**
 * Pinch scale for a live touch gesture: ignores tiny spread changes and damps the rest
 * with PINCH_SENSITIVITY, measured from the edge of the dead zone so it starts smoothly.
 */
export function computeTouchPinchScale(
  initialScale: number,
  currentDistance: number,
  initialDistance: number,
): number {
  const delta = currentDistance - initialDistance;
  if (Math.abs(delta) <= PINCH_DEADZONE_PX) {
    return clampScale(initialScale);
  }
  const effective = currentDistance - Math.sign(delta) * PINCH_DEADZONE_PX;
  return computePinchScale(initialScale, effective, initialDistance, PINCH_SENSITIVITY);
}

export function isScaleNear(
  scale: number,
  target: number,
  epsilon: number = ZOOMED_EPSILON,
): boolean {
  return Math.abs(scale - target) <= epsilon;
}

export function isScaleZoomed(
  scale: number,
  fitScale: number,
  epsilon: number = ZOOMED_EPSILON,
): boolean {
  return scale > fitScale + epsilon;
}

export function nextDoubleTapFitMode(
  scale: number,
  widthScale: number,
  _pageScale: number,
): 'width' | 'page' {
  if (isScaleNear(scale, widthScale)) {
    return 'page';
  }
  return 'width';
}

export function adjustPanForPinch(input: {
  pan: Pan;
  viewportCenter: Point;
  focal: Point;
  scaleRatio: number;
}): Pan {
  const { pan, viewportCenter, focal, scaleRatio } = input;
  return {
    x: (focal.x - viewportCenter.x) * (1 - scaleRatio) + pan.x * scaleRatio,
    y: (focal.y - viewportCenter.y) * (1 - scaleRatio) + pan.y * scaleRatio,
  };
}

export function clampPan(
  pan: Pan,
  bounds: ViewportBounds,
  origin: 'center' | 'topLeft' = 'center',
): Pan {
  if (origin === 'center') {
    const offset = bounds.layoutOffset ?? { x: 0, y: 0 };
    const axis = (value: number, page: number, view: number, off: number) => {
      if (page <= view) {
        return 0;
      }
      const max = (page - view) / 2;
      return clamp(value, -max - off, max - off) + 0;
    };
    return {
      x: axis(pan.x, bounds.pageWidth, bounds.viewportWidth, offset.x),
      y: axis(pan.y, bounds.pageHeight, bounds.viewportHeight, offset.y),
    };
  }

  const minX = Math.min(0, bounds.viewportWidth - bounds.pageWidth);
  const minY = Math.min(0, bounds.viewportHeight - bounds.pageHeight);
  return {
    x: clamp(pan.x, minX, 0) + 0,
    y: clamp(pan.y, minY, 0) + 0,
  };
}

export function adjustScrollForPinch(
  scroll: Pan,
  focalInContainer: Point,
  scaleRatio: number,
): Pan {
  return {
    x: (scroll.x + focalInContainer.x) * scaleRatio - focalInContainer.x,
    y: (scroll.y + focalInContainer.y) * scaleRatio - focalInContainer.y,
  };
}
