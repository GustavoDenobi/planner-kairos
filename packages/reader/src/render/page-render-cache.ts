import type * as pdfjs from 'pdfjs-dist';

/** Soma de todas as páginas guardadas; cada pixel ocupa 4 bytes (cerca de 100 MB no total). */
const MAX_CACHED_PIXELS = 24_000_000;

type RenderCacheEntry = {
  canvas: HTMLCanvasElement;
  lastUsed: number;
};

const renderCache = new WeakMap<pdfjs.PDFDocumentProxy, Map<string, RenderCacheEntry>>();

function cacheKey(pageNumber: number, scale: number): string {
  return `${pageNumber}:${scale.toFixed(4)}`;
}

/** Solta a memória na hora, sem esperar a coleta de lixo. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function evictOldestEntries(entries: Map<string, RenderCacheEntry>): void {
  const pixelsOf = ({ canvas }: RenderCacheEntry) => canvas.width * canvas.height;
  let total = [...entries.values()].reduce((sum, entry) => sum + pixelsOf(entry), 0);
  const oldestFirst = [...entries.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  for (const [key, entry] of oldestFirst) {
    if (total <= MAX_CACHED_PIXELS) {
      return;
    }
    total -= pixelsOf(entry);
    entries.delete(key);
    releaseCanvas(entry.canvas);
  }
}

export function getCachedPageRender(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  scale: number,
): HTMLCanvasElement | null {
  const pdfCache = renderCache.get(pdf);
  if (!pdfCache) {
    return null;
  }

  const entry = pdfCache.get(cacheKey(pageNumber, scale));
  if (!entry) {
    return null;
  }

  entry.lastUsed = performance.now();
  return entry.canvas;
}

export function storeCachedPageRender(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  scale: number,
  sourceCanvas: HTMLCanvasElement,
): void {
  let pdfCache = renderCache.get(pdf);
  if (!pdfCache) {
    pdfCache = new Map();
    renderCache.set(pdf, pdfCache);
  }

  const key = cacheKey(pageNumber, scale);
  const existing = pdfCache.get(key);
  if (existing) {
    existing.lastUsed = performance.now();
    return;
  }

  // Com muito zoom, uma página só já passa do limite: não vale copiar.
  if (sourceCanvas.width * sourceCanvas.height > MAX_CACHED_PIXELS / 2) {
    return;
  }

  const cachedCanvas = document.createElement('canvas');
  cachedCanvas.width = sourceCanvas.width;
  cachedCanvas.height = sourceCanvas.height;
  const context = cachedCanvas.getContext('2d');
  if (!context) {
    return;
  }

  context.drawImage(sourceCanvas, 0, 0);
  pdfCache.set(key, { canvas: cachedCanvas, lastUsed: performance.now() });
  evictOldestEntries(pdfCache);
}

export function clearPdfRenderCache(pdf: pdfjs.PDFDocumentProxy): void {
  renderCache.delete(pdf);
}
