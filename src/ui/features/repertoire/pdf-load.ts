import type * as pdfjs from 'pdfjs-dist';
import type { OfflineUseCases } from '@/application/offline';
import { OFFLINE_SIZE_WARNING_BYTES } from '@/application/offline/types';
import type { ResolvedPieceFile } from '@/application/offline';
import type { PieceFileOpenFailure } from '@/domain/repertoire';
import {
  configurePdfjsAssets,
  isPdfReaderSupported,
  openPdfSource,
  type PdfDownloadProgressHandler,
} from '@kairos/reader/render';

configurePdfjsAssets(`${import.meta.env.BASE_URL}pdfjs/`);

export {
  openPdfDocument,
  printPdfBytes,
  printPdfDocument,
  revokePdfObjectUrl,
  wirePdfDownloadProgress,
} from '@kairos/reader/render';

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
  const opened = await openPdfSource(
    resolved.source === 'local'
      ? { kind: 'data', data: resolved.data }
      : { kind: 'url', url: resolved.url },
    onDownloadProgress,
    abortSignal,
  );
  if (opened.status === 'aborted') {
    return ABORTED_LOAD;
  }
  if (opened.status === 'failed') {
    return failedLoad({ reason: opened.reason }, resolved);
  }
  return {
    resolved,
    pdfDocument: opened.pdfDocument,
    downloadUrl: opened.downloadUrl,
    aborted: false,
    failure: null,
  };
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
