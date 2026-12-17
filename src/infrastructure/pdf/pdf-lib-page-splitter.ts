import { PDFDocument } from 'pdf-lib';
import type { PdfPageSplitter } from '@/application/ports';

/** Recorte de PDF no próprio navegador, com pdf-lib (o arquivo não passa por outro servidor). */
export function createPdfLibPageSplitter(): PdfPageSplitter {
  return {
    async extractPageGroups(sourceUrl, pageGroups) {
      const response = await fetch(sourceUrl);
      if (!response.ok) {
        throw new Error(`pdf_download_${response.status}`);
      }
      const source = await PDFDocument.load(await response.arrayBuffer(), {
        ignoreEncryption: true,
        updateMetadata: false,
      });
      const pageCount = source.getPageCount();

      const outputs: Blob[] = [];
      for (const group of pageGroups) {
        const indexes = group.filter((index) => index >= 0 && index < pageCount);
        if (indexes.length === 0) {
          throw new Error('pdf_empty_page_group');
        }
        const target = await PDFDocument.create();
        const pages = await target.copyPages(source, indexes);
        pages.forEach((page) => target.addPage(page));
        const bytes = await target.save();
        outputs.push(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      }
      return outputs;
    },

    async extractFirstPage(source) {
      const document = await PDFDocument.load(await source.arrayBuffer(), {
        ignoreEncryption: true,
        updateMetadata: false,
      });
      if (document.getPageCount() === 0) {
        throw new Error('pdf_empty');
      }
      const target = await PDFDocument.create();
      const [page] = await target.copyPages(document, [0]);
      target.addPage(page);
      const bytes = await target.save();
      return new Blob([bytes as BlobPart], { type: 'application/pdf' });
    },
  };
}
