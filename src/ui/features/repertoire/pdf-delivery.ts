import type * as pdfjs from 'pdfjs-dist';
import { downloadBlob } from '@kairos/ui/download-url';
import { getNativeFiles } from '@kairos/ui/native-files';

export function pdfShareFilename(name?: string | null): string {
  const trimmed = name?.trim();
  if (!trimmed) {
    return 'partitura.pdf';
  }
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

export { isShareCancellation } from '@kairos/ui/share-cancellation';

export async function sharePdfDocument(
  pdf: pdfjs.PDFDocumentProxy,
  filename?: string | null,
): Promise<void> {
  await sharePdfBytes(await pdf.getData(), filename);
}

export async function sharePdfBytes(data: Uint8Array, filename?: string | null): Promise<void> {
  const file = new File([new Blob([data], { type: 'application/pdf' })], pdfShareFilename(filename), {
    type: 'application/pdf',
  });

  const nativeFiles = getNativeFiles();
  if (nativeFiles) {
    await nativeFiles.share(file);
    return;
  }

  if (!navigator.canShare?.({ files: [file] }) || typeof navigator.share !== 'function') {
    throw new Error('share_unavailable');
  }

  await navigator.share({ files: [file], title: file.name });
}

export function downloadPdfBytes(data: Uint8Array, filename?: string | null): Promise<void> {
  return downloadBlob(new Blob([data], { type: 'application/pdf' }), pdfShareFilename(filename));
}
