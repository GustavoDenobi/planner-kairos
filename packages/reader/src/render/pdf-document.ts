import { getNativeFiles } from '@kairos/ui/native-files';
import * as pdfjs from 'pdfjs-dist';
import type { PdfDownloadProgressHandler } from './load-progress';
import { classifyPdfLoadError, type PdfLoadFailureReason } from './pdf-load-errors';

/**
 * Acima disto o pdf.js reduz a imagem ao decodificar. Só alcança páginas escaneadas
 * a uns 600 dpi, que ocupariam mais de 130 MB cada; reduzidas, seguem nítidas na tela.
 */
const MAX_DECODED_IMAGE_BYTES = 24_000_000 * 4;

let pdfjsLoadOptions: { useWasm: boolean; useWorkerFetch: boolean; wasmUrl?: string } = {
  useWasm: true,
  useWorkerFetch: true,
};

/**
 * Diz ao pdf.js onde estão o worker e o wasm servidos pelo app
 * (ex.: `${import.meta.env.BASE_URL}pdfjs/`). Chame uma vez, antes de abrir documentos.
 */
export function configurePdfjsAssets(assetBase: string): void {
  pdfjs.GlobalWorkerOptions.workerSrc = `${assetBase}pdf.worker.min.mjs`;
  pdfjsLoadOptions = { useWasm: true, useWorkerFetch: true, wasmUrl: `${assetBase}wasm/` };
}

export function revokePdfObjectUrl(url: string | null | undefined): void {
  if (url?.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

export function createPdfObjectUrl(data: ArrayBuffer): string {
  return URL.createObjectURL(new Blob([data.slice(0)], { type: 'application/pdf' }));
}

export function wirePdfDownloadProgress(
  task: pdfjs.PDFDocumentLoadingTask,
  onDownloadProgress?: PdfDownloadProgressHandler,
): void {
  if (!onDownloadProgress) {
    return;
  }

  task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
    onDownloadProgress(loaded, total);
  };
}

export async function awaitPdfLoadingTask(
  loadingTask: pdfjs.PDFDocumentLoadingTask,
  abortSignal?: AbortSignal,
): Promise<pdfjs.PDFDocumentProxy> {
  if (!abortSignal) {
    return loadingTask.promise;
  }

  if (abortSignal.aborted) {
    void loadingTask.destroy();
    throw new DOMException('Aborted', 'AbortError');
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      void loadingTask.destroy();
      reject(new DOMException('Aborted', 'AbortError'));
    };

    abortSignal.addEventListener('abort', onAbort, { once: true });

    loadingTask.promise
      .then((document) => {
        abortSignal.removeEventListener('abort', onAbort);
        if (abortSignal.aborted) {
          void loadingTask.destroy();
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        resolve(document);
      })
      .catch((error: unknown) => {
        abortSignal.removeEventListener('abort', onAbort);
        reject(error);
      });
  });
}

export function openPdfDocument(
  source: { data: ArrayBuffer } | { url: string },
): pdfjs.PDFDocumentLoadingTask {
  if ('data' in source) {
    return pdfjs.getDocument({
      data: new Uint8Array(source.data.slice(0)),
      canvasMaxAreaInBytes: MAX_DECODED_IMAGE_BYTES,
      ...pdfjsLoadOptions,
    });
  }

  return pdfjs.getDocument({
    url: source.url,
    canvasMaxAreaInBytes: MAX_DECODED_IMAGE_BYTES,
    ...pdfjsLoadOptions,
  });
}

/** Origem do PDF: bytes já no aparelho ou um endereço para baixar. */
export type PdfSource = { kind: 'data'; data: ArrayBuffer } | { kind: 'url'; url: string };

export type OpenPdfSourceResult =
  | { status: 'opened'; pdfDocument: pdfjs.PDFDocumentProxy; downloadUrl: string }
  | { status: 'aborted' }
  | { status: 'failed'; reason: PdfLoadFailureReason };

/**
 * Abre um PDF de qualquer origem. `downloadUrl` é o endereço para baixar a
 * partitura (um blob: para bytes locais; revogue com `revokePdfObjectUrl`).
 */
export async function openPdfSource(
  source: PdfSource,
  onDownloadProgress?: PdfDownloadProgressHandler,
  abortSignal?: AbortSignal,
): Promise<OpenPdfSourceResult> {
  let localDownloadUrl: string | null = null;
  try {
    if (source.kind === 'data') {
      localDownloadUrl = createPdfObjectUrl(source.data);
      onDownloadProgress?.(source.data.byteLength, source.data.byteLength);
      const loadingTask = openPdfDocument({ data: source.data });
      wirePdfDownloadProgress(loadingTask, onDownloadProgress);
      const pdfDocument = await awaitPdfLoadingTask(loadingTask, abortSignal);
      return { status: 'opened', pdfDocument, downloadUrl: localDownloadUrl };
    }

    const loadingTask = openPdfDocument({ url: source.url });
    wirePdfDownloadProgress(loadingTask, onDownloadProgress);
    const pdfDocument = await awaitPdfLoadingTask(loadingTask, abortSignal);
    return { status: 'opened', pdfDocument, downloadUrl: source.url };
  } catch (error) {
    revokePdfObjectUrl(localDownloadUrl);
    if (abortSignal?.aborted) {
      return { status: 'aborted' };
    }
    return { status: 'failed', reason: classifyPdfLoadError(error) };
  }
}

export async function printPdfDocument(pdf: pdfjs.PDFDocumentProxy): Promise<void> {
  await printPdfBytes(await pdf.getData());
}

export async function printPdfBytes(data: Uint8Array): Promise<void> {
  // O WebView do app nativo não imprime: quem imprime é o sistema.
  const nativeFiles = getNativeFiles();
  if (nativeFiles) {
    await nativeFiles.print(
      new File([new Blob([data])], 'partitura.pdf', { type: 'application/pdf' }),
    );
    return;
  }

  const blobUrl = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));

  await new Promise<void>((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    Object.assign(iframe.style, {
      position: 'fixed',
      width: '0',
      height: '0',
      border: 'none',
      visibility: 'hidden',
    });

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) {
        return;
      }
      cleanedUp = true;
      iframe.remove();
      revokePdfObjectUrl(blobUrl);
      resolve();
    };

    iframe.onerror = () => {
      iframe.remove();
      revokePdfObjectUrl(blobUrl);
      reject(new Error('print_load_failed'));
    };

    iframe.onload = () => {
      const printWindow = iframe.contentWindow;
      if (!printWindow) {
        iframe.remove();
        revokePdfObjectUrl(blobUrl);
        reject(new Error('print_unavailable'));
        return;
      }

      printWindow.addEventListener('afterprint', cleanup, { once: true });
      printWindow.focus();
      printWindow.print();
      window.setTimeout(cleanup, 120_000);
    };

    iframe.src = blobUrl;
    document.body.appendChild(iframe);
  });
}
