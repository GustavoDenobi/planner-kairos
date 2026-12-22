import type * as pdfjs from "pdfjs-dist";
import type { ScoreAnnotation } from '../format';
import { releaseCanvas } from "./page-render-cache";
import { schedulePageWork } from "./page-work-queue";

/** Normalized (0–1) rectangle of a page, relative to its full size. */
export type PageContentRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const FULL_PAGE_RECT: PageContentRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

const SAMPLE_WIDTH_PX = 200;
/** Luminance below this counts as ink (0–255). Tolerates yellowed paper and scan noise. */
const INK_LUMINANCE_THRESHOLD = 200;
/** A row/column needs at least this share of ink pixels to count (ignores specks). */
const MIN_INK_SHARE = 0.004;
/** Breathing room kept around the detected content, as a share of the page. */
const CONTENT_PADDING = 0.02;
/** Only crop when it actually removes something meaningful. */
const MIN_USEFUL_CROP = 0.03;

/** Finds the inked area of one ink-count profile; returns [start, end) or null. */
function inkSpan(
  counts: Uint32Array,
  length: number,
  minInk: number,
): [number, number] | null {
  let start = -1;
  let end = -1;
  for (let index = 0; index < counts.length; index += 1) {
    if (counts[index]! >= minInk) {
      if (start < 0) start = index;
      end = index + 1;
    }
  }
  return start < 0 ? null : [start / length, end / length];
}

/** A blank stretch at least this tall (share of the page) splits ink into bands. */
const STRAY_BAND_GAP = 0.04;
/** An edge band with less than this share of the page's ink is a header/footer mark. */
const STRAY_BAND_INK_SHARE = 0.01;
/** Only bands inside this top/bottom share of the page can be stray. */
const STRAY_BAND_EDGE = 0.12;

/**
 * Vertical ink span ignoring small isolated bands at the top or bottom (page
 * numbers, running headers, copyright lines), which would otherwise keep a
 * large blank strip between them and the music.
 */
function trimStrayRowBands(
  counts: Uint32Array,
  length: number,
  minInk: number,
): [number, number] | null {
  const minGap = Math.max(1, Math.round(length * STRAY_BAND_GAP));
  const bands: { start: number; end: number; ink: number }[] = [];
  let total = 0;
  let blankRun = 0;
  for (let index = 0; index < counts.length; index += 1) {
    const value = counts[index]!;
    if (value < minInk) {
      blankRun += 1;
      continue;
    }
    total += value;
    const last = bands[bands.length - 1];
    if (last && blankRun < minGap) {
      last.end = index + 1;
      last.ink += value;
    } else {
      bands.push({ start: index, end: index + 1, ink: value });
    }
    blankRun = 0;
  }
  if (bands.length === 0) return null;
  const edge = length * STRAY_BAND_EDGE;
  const isStray = (band: { start: number; end: number; ink: number }) =>
    band.ink < total * STRAY_BAND_INK_SHARE &&
    (band.end <= edge || band.start >= length - edge);
  let first = 0;
  let last = bands.length - 1;
  while (first < last && isStray(bands[first]!)) first += 1;
  while (last > first && isStray(bands[last]!)) last -= 1;
  return [bands[first]!.start / length, bands[last]!.end / length];
}

/** One byte per sample pixel: 1 where the page has ink. */
export type InkSample = { ink: Uint8Array; width: number; height: number };

/** Marks the inked pixels of an RGBA sample. */
export function inkSampleFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): InkSample {
  const ink = new Uint8Array(width * height);
  for (let index = 0; index < ink.length; index += 1) {
    const offset = index * 4;
    if (data[offset + 3]! < 128) continue;
    const luminance =
      0.299 * data[offset]! +
      0.587 * data[offset + 1]! +
      0.114 * data[offset + 2]!;
    if (luminance < INK_LUMINANCE_THRESHOLD) ink[index] = 1;
  }
  return { ink, width, height };
}

/** Squared distance from p to the segment ab. */
function segmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq > 0
      ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
      : 0;
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

/**
 * Clears the ink hidden by cover (erase) annotations. Geometry is normalized
 * (0–1 on each axis), like the overlay's stretched 1×1 viewBox.
 */
export function eraseCoveredInk(
  sample: InkSample,
  covers: readonly ScoreAnnotation[],
): InkSample {
  if (covers.length === 0) return sample;
  const { width, height } = sample;
  const ink = sample.ink.slice();
  const clear = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    hit: (x: number, y: number) => boolean,
  ) => {
    const left = Math.max(0, Math.floor(x0 * width));
    const right = Math.min(width, Math.ceil(x1 * width));
    const top = Math.max(0, Math.floor(y0 * height));
    const bottom = Math.min(height, Math.ceil(y1 * height));
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        if (hit((x + 0.5) / width, (y + 0.5) / height)) ink[y * width + x] = 0;
      }
    }
  };
  for (const { type, geometry } of covers) {
    if (type !== "cover") continue;
    if ("points" in geometry) {
      const half = geometry.strokeWidth / 2;
      const halfSq = half * half;
      const points = geometry.points;
      for (let index = 0; index < points.length; index += 1) {
        const a = points[index]!;
        const b = points[index + 1] ?? a;
        clear(
          Math.min(a.x, b.x) - half,
          Math.min(a.y, b.y) - half,
          Math.max(a.x, b.x) + half,
          Math.max(a.y, b.y) + half,
          (x, y) => segmentDistanceSq(x, y, a.x, a.y, b.x, b.y) <= halfSq,
        );
      }
    } else if ("width" in geometry) {
      clear(
        geometry.x,
        geometry.y,
        geometry.x + geometry.width,
        geometry.y + geometry.height,
        () => true,
      );
    }
  }
  return { ink, width, height };
}

/** Pure detection over an ink sample. */
export function detectContentRectFromInk({
  ink,
  width,
  height,
}: InkSample): PageContentRect {
  const rowInk = new Uint32Array(height);
  const columnInk = new Uint32Array(width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (ink[y * width + x]) {
        rowInk[y] += 1;
        columnInk[x] += 1;
      }
    }
  }

  const rows = trimStrayRowBands(
    rowInk,
    height,
    Math.max(1, Math.ceil(width * MIN_INK_SHARE)),
  );
  const columns = inkSpan(
    columnInk,
    width,
    Math.max(1, Math.ceil(height * MIN_INK_SHARE)),
  );
  if (!rows || !columns) {
    return FULL_PAGE_RECT;
  }

  const x0 = Math.max(0, columns[0] - CONTENT_PADDING);
  const x1 = Math.min(1, columns[1] + CONTENT_PADDING);
  const y0 = Math.max(0, rows[0] - CONTENT_PADDING);
  const y1 = Math.min(1, rows[1] + CONTENT_PADDING);
  if (1 - (x1 - x0) < MIN_USEFUL_CROP && 1 - (y1 - y0) < MIN_USEFUL_CROP) {
    return FULL_PAGE_RECT;
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Pure detection over RGBA pixels; exported for tests. */
export function detectContentRectFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): PageContentRect {
  return detectContentRectFromInk(inkSampleFromPixels(data, width, height));
}

/** Renders the page small and marks its ink; `width` is the sample width in px. */
export async function samplePageInk(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  width = SAMPLE_WIDTH_PX,
): Promise<InkSample | null> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return null;
  }
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport, canvas }).promise;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const sample = inkSampleFromPixels(data, canvas.width, canvas.height);
  releaseCanvas(canvas);
  return sample;
}

const sampleCache = new WeakMap<
  pdfjs.PDFDocumentProxy,
  Map<number, Promise<InkSample | null>>
>();
const settledSamples = new WeakMap<
  pdfjs.PDFDocumentProxy,
  Map<number, InkSample | null>
>();
/** Last crop per sample, keyed by its covers, so re-renders do not rescan. */
const cropMemo = new WeakMap<
  InkSample,
  { key: string; rect: PageContentRect }
>();

function coversOf(
  annotations: readonly ScoreAnnotation[] | undefined,
): ScoreAnnotation[] {
  return annotations
    ? annotations.filter((annotation) => annotation.type === "cover")
    : [];
}

function cropFromSample(
  sample: InkSample | null,
  annotations: readonly ScoreAnnotation[] | undefined,
): PageContentRect {
  if (!sample) return FULL_PAGE_RECT;
  const covers = coversOf(annotations);
  const key = JSON.stringify(covers.map((cover) => cover.geometry));
  const memo = cropMemo.get(sample);
  if (memo && memo.key === key) return memo.rect;
  const rect = detectContentRectFromInk(eraseCoveredInk(sample, covers));
  cropMemo.set(sample, { key, rect });
  return rect;
}

/**
 * The page's crop if its detection already finished, without waiting.
 * Ink hidden by the given cover annotations does not count as content.
 */
export function peekPageContentRect(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  annotations?: readonly ScoreAnnotation[],
): PageContentRect | undefined {
  const settled = settledSamples.get(pdf);
  if (!settled?.has(pageNumber)) return undefined;
  return cropFromSample(settled.get(pageNumber)!, annotations);
}

export async function getPageContentRect(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  annotations?: readonly ScoreAnnotation[],
): Promise<PageContentRect> {
  let pdfCache = sampleCache.get(pdf);
  if (!pdfCache) {
    pdfCache = new Map();
    sampleCache.set(pdf, pdfCache);
  }
  let pending = pdfCache.get(pageNumber);
  if (!pending) {
    let detected: InkSample | null = null;
    pending = schedulePageWork(pdf, pageNumber, "sample", async () => {
      detected = await samplePageInk(pdf, pageNumber);
    })
      .done.then(() => detected)
      .catch(() => null)
      .then((sample) => {
        let settled = settledSamples.get(pdf);
        if (!settled) {
          settled = new Map();
          settledSamples.set(pdf, settled);
        }
        settled.set(pageNumber, sample);
        return sample;
      });
    pdfCache.set(pageNumber, pending);
  }
  return cropFromSample(await pending, annotations);
}

/** Extra room around annotations so marks and note markers are not flush with the edge. */
const ANNOTATION_PADDING = 0.02;
/** Rough glyph width as a share of the font size, for estimating text extent. */
const TEXT_ADVANCE_RATIO = 0.6;
/** Note markers are drawn as a small icon around their anchor point. */
const NOTE_MARKER_SIZE = 0.04;

/** Normalized bounds of every annotation on a page, or null when there are none. */
export function annotationsBoundsRect(
  annotations: readonly ScoreAnnotation[],
  pageAspectRatio: number,
): PageContentRect | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const include = (
    left: number,
    top: number,
    right: number,
    bottom: number,
  ) => {
    x0 = Math.min(x0, left);
    y0 = Math.min(y0, top);
    x1 = Math.max(x1, right);
    y1 = Math.max(y1, bottom);
  };

  for (const { type, geometry } of annotations) {
    // Covers hide content; they never need extra room.
    if (type === "cover") continue;
    if ("points" in geometry) {
      const half = geometry.strokeWidth / 2;
      for (const point of geometry.points) {
        include(point.x - half, point.y - half, point.x + half, point.y + half);
      }
    } else if ("content" in geometry) {
      // Text is drawn with fontSize * aspect in page-height units and squeezed by 1 / aspect horizontally.
      const lineHeight = geometry.fontSize * pageAspectRatio;
      const longestLine = Math.max(
        0,
        ...geometry.content.split("\n").map((line) => line.length),
      );
      const width = longestLine * geometry.fontSize * TEXT_ADVANCE_RATIO;
      const lines = geometry.content.split("\n").length;
      include(
        geometry.x,
        geometry.y,
        geometry.x + width,
        geometry.y + lineHeight * lines,
      );
    } else if ("width" in geometry) {
      include(
        geometry.x,
        geometry.y,
        geometry.x + geometry.width,
        geometry.y + geometry.height,
      );
    } else {
      include(
        geometry.x - NOTE_MARKER_SIZE,
        geometry.y - NOTE_MARKER_SIZE,
        geometry.x + NOTE_MARKER_SIZE,
        geometry.y + NOTE_MARKER_SIZE,
      );
    }
  }

  if (!Number.isFinite(x0)) {
    return null;
  }
  const left = Math.max(0, x0 - ANNOTATION_PADDING);
  const top = Math.max(0, y0 - ANNOTATION_PADDING);
  const right = Math.min(1, x1 + ANNOTATION_PADDING);
  const bottom = Math.min(1, y1 + ANNOTATION_PADDING);
  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * The page's content crop, widened so it never hides the page's annotations
 * (marks written in the margin keep the margin visible).
 */
export function cropForPage(
  documentCrop: PageContentRect,
  ...pageRects: (PageContentRect | null | undefined)[]
): PageContentRect {
  if (documentCrop === FULL_PAGE_RECT) {
    return documentCrop;
  }
  let x0 = documentCrop.x;
  let y0 = documentCrop.y;
  let x1 = documentCrop.x + documentCrop.width;
  let y1 = documentCrop.y + documentCrop.height;
  for (const rect of pageRects) {
    if (!rect) continue;
    x0 = Math.min(x0, rect.x);
    y0 = Math.min(y0, rect.y);
    x1 = Math.max(x1, rect.x + rect.width);
    y1 = Math.max(y1, rect.y + rect.height);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
