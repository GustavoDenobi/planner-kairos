import type { OfflineUseCases } from '@/application/offline';
import { OFFLINE_SIZE_WARNING_BYTES } from '@/application/offline/types';
import type { ResolvedPieceFile } from '@/application/offline';
import type { PieceFileOpenFailure } from '@/domain/repertoire';
import type { PdfDownloadProgressHandler } from '@/ui/features/repertoire/hybrid-load-progress';
import {
  classifyPdfLoadError,
  isPdfReaderSupported,
} from '@/ui/features/repertoire/pdf-load-errors';
import * as pdfjs from 'pdfjs-dist';

const pdfjsAssetBase = `${import.meta.env.BASE_URL}pdfjs/`;

pdfjs.GlobalWorkerOptions.workerSrc = `${pdfjsAssetBase}pdf.worker.min.mjs`;

const PDFJS_LOAD_OPTIONS = {
  useWasm: true,
  useWorkerFetch: true,
  wasmUrl: `${pdfjsAssetBase}wasm/`,
} as const;

export function revokePdfObjectUrl(url: string | null | undefined): void {
  if (url?.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

function createPdfObjectUrl(data: ArrayBuffer): string {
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

async function awaitPdfLoadingTask(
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
      ...PDFJS_LOAD_OPTIONS,
    });
  }

  return pdfjs.getDocument({
    url: source.url,
    ...PDFJS_LOAD_OPTIONS,
  });
}

export type PdfDocumentLoad = {
  resolved: ResolvedPieceFile | null;
  pdfDocument: pdfjs.PDFDocumentProxy | null;
  downloadUrl: string | null;
  /** O carregamento foi cancelado (troca de arquivo, saída do leitor). */
  aborted: boolean;
  /** Motivo da falha, quando não abriu e não foi cancelado. */
  failure: PieceFileOpenFailure | null;
};

const ABORTED_LOAD: PdfDocumentLoad = {
  resolved: null,
  pdfDocument: null,
  downloadUrl: null,
  aborted: true,
  failure: null,
};

function failedLoad(
  failure: PieceFileOpenFailure,
  resolved: ResolvedPieceFile | null = null,
): PdfDocumentLoad {
  return { resolved, pdfDocument: null, downloadUrl: null, aborted: false, failure };
}

async function openResolvedPdf(
  resolved: ResolvedPieceFile,
  onDownloadProgress?: PdfDownloadProgressHandler,
  abortSignal?: AbortSignal,
): Promise<PdfDocumentLoad> {
  let localDownloadUrl: string | null = null;
  try {
    if (resolved.source === 'local') {
      localDownloadUrl = createPdfObjectUrl(resolved.data);
      onDownloadProgress?.(resolved.data.byteLength, resolved.data.byteLength);
      const loadingTask = openPdfDocument({ data: resolved.data });
      wirePdfDownloadProgress(loadingTask, onDownloadProgress);
      const pdfDocument = await awaitPdfLoadingTask(loadingTask, abortSignal);
      return {
        resolved,
        pdfDocument,
        downloadUrl: localDownloadUrl,
        aborted: false,
        failure: null,
      };
    }

    const loadingTask = openPdfDocument({ url: resolved.url });
    wirePdfDownloadProgress(loadingTask, onDownloadProgress);
    const pdfDocument = await awaitPdfLoadingTask(loadingTask, abortSignal);
    return {
      resolved,
      pdfDocument,
      downloadUrl: resolved.url,
      aborted: false,
      failure: null,
    };
  } catch (error) {
    revokePdfObjectUrl(localDownloadUrl);
    if (abortSignal?.aborted) {
      return ABORTED_LOAD;
    }
    return failedLoad({ reason: classifyPdfLoadError(error) }, resolved);
  }
}

/**
 * Abre a partitura para leitura: cópia do aparelho ou servidor. Em caso de
 * falha, `failure` diz o motivo (permissão, conexão, PDF, navegador).
 */
export async function resolvePdfDocument(
  offline: OfflineUseCases,
  organizationId: string,
  pieceId: string,
  fileId: string,
  onDownloadProgress?: PdfDownloadProgressHandler,
  abortSignal?: AbortSignal,
): Promise<PdfDocumentLoad> {
  if (!isPdfReaderSupported()) {
    return failedLoad({ reason: 'browser_unsupported' });
  }

  const result = await offline.resolvePieceFileForReading(organizationId, pieceId, fileId);
  if (abortSignal?.aborted) {
    return ABORTED_LOAD;
  }
  if (!result.ok) {
    return failedLoad(result.error);
  }

  const load = await openResolvedPdf(result.value, onDownloadProgress, abortSignal);
  if (load.aborted || !load.failure || result.value.source !== 'local') {
    return load;
  }

  // A cópia salva no aparelho não abriu: apaga e tenta pelo servidor.
  const remote = await offline.resolvePieceFileForReading(organizationId, pieceId, fileId, {
    discardLocalCopy: true,
  });
  if (abortSignal?.aborted) {
    return ABORTED_LOAD;
  }
  if (!remote.ok) {
    return failedLoad(remote.error);
  }
  return openResolvedPdf(remote.value, onDownloadProgress, abortSignal);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function shouldWarnDownloadSize(bytes: number): boolean {
  return bytes > OFFLINE_SIZE_WARNING_BYTES;
}

export async function printPdfDocument(pdf: pdfjs.PDFDocumentProxy): Promise<void> {
  await printPdfBytes(await pdf.getData());
}

export async function printPdfBytes(data: Uint8Array): Promise<void> {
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
