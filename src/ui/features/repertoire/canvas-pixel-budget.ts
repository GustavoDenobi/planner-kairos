/**
 * Browsers cap canvas backing stores (iOS Safari: ~16.7M pixels per canvas and a
 * few hundred MB in total). With a deep zoom, CSS size × devicePixelRatio blows past
 * that and the tab is killed. These budgets keep each bitmap bounded; the canvas is
 * then stretched by CSS, trading sharpness for stability only at extreme zoom.
 */
export const PDF_PAGE_CANVAS_MAX_PIXELS = 12_000_000;
export const ANNOTATION_CANVAS_MAX_PIXELS = 4_000_000;
export const CANVAS_MAX_DIMENSION = 8192;

/**
 * The pixel ratio to use for a canvas whose CSS size is width × height, never above
 * the desired ratio and never letting the bitmap exceed maxPixels or maxDimension.
 */
export function cappedCanvasPixelRatio(
  cssWidth: number,
  cssHeight: number,
  desiredRatio: number,
  maxPixels: number,
  maxDimension: number = CANVAS_MAX_DIMENSION,
): number {
  if (!(cssWidth > 0) || !(cssHeight > 0) || !(desiredRatio > 0)) {
    return desiredRatio > 0 ? desiredRatio : 1;
  }

  const areaRatio = Math.sqrt(maxPixels / (cssWidth * cssHeight));
  const dimensionRatio = maxDimension / Math.max(cssWidth, cssHeight);
  return Math.min(desiredRatio, areaRatio, dimensionRatio);
}
