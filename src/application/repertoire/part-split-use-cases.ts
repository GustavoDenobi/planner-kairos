import type { FileStorage } from '@/application/ports/file-storage';
import type { PartRepository } from '@/application/ports/part-repository';
import type { PdfPageSplitter } from '@/application/ports/pdf-page-splitter';
import type { PieceFileRepository } from '@/application/ports/piece-file-repository';
import type { PieceRepository } from '@/application/ports/piece-repository';
import type { PartSplitSegment, PieceFileWithLinks } from '@/domain/repertoire';
import {
  partSplitFileName,
  partSplitPageIndexes,
  validatePartSplitSegments,
} from '@/domain/repertoire';
import { Result } from '@/domain/shared';
import { attachPieceFile, removePieceFile } from './file-use-cases';

export type SplitPieceFileInput = {
  pieceId: string;
  sourceFileId: string;
  /** Total de páginas do PDF de origem (lido no navegador ao revisar). */
  pageCount: number;
  segments: PartSplitSegment[];
  /** Apaga o PDF completo depois de criar as partes. */
  removeSource: boolean;
};

export type SplitPieceFileProgress = { done: number; total: number };

export type SplitPieceFileDeps = {
  pieceRepo: PieceRepository;
  fileRepo: PieceFileRepository;
  partRepo: PartRepository;
  fileStorage: FileStorage;
  pdfSplitter: PdfPageSplitter;
};

/**
 * Cria um arquivo por trecho, já ligado à sua parte, e passa a obra para
 * "distribuída". Se um envio falhar no meio, os arquivos já criados ficam
 * (o erro informa quantos) e o PDF de origem não é apagado.
 */
export async function splitPieceFileIntoParts(
  deps: SplitPieceFileDeps,
  organizationId: string,
  input: SplitPieceFileInput,
  onProgress?: (progress: SplitPieceFileProgress) => void,
) {
  const piece = await deps.pieceRepo.getById(organizationId, input.pieceId);
  if (!piece) {
    return Result.fail('not_found');
  }
  const source = piece.files.find((file) => file.id === input.sourceFileId);
  if (!source || source.kind !== 'score' || source.mimeType !== 'application/pdf') {
    return Result.fail('not_a_pdf');
  }

  const segmentsError = validatePartSplitSegments(input.segments, input.pageCount);
  if (segmentsError) {
    return Result.fail(segmentsError);
  }
  const segments = [...input.segments].sort((left, right) => left.startPage - right.startPage);

  let blobs: Blob[];
  try {
    const url = await deps.fileStorage.getSignedUrl(source.storageKey);
    blobs = await deps.pdfSplitter.extractPageGroups(url, segments.map(partSplitPageIndexes));
  } catch {
    return Result.fail('split_failed');
  }

  const created: PieceFileWithLinks[] = [];
  onProgress?.({ done: 0, total: segments.length });
  for (const [index, segment] of segments.entries()) {
    const file = new File([blobs[index]], partSplitFileName(segment.label), {
      type: 'application/pdf',
    });
    const attached = await attachPieceFile(
      deps.pieceRepo,
      deps.fileRepo,
      deps.partRepo,
      deps.fileStorage,
      organizationId,
      {
        pieceId: input.pieceId,
        file,
        title: segment.label,
        partLinks: segment.partId
          ? [{ partId: segment.partId, partDivisionId: segment.partDivisionId }]
          : [],
      },
    );
    if (!attached.ok) {
      return Result.fail(`partial_failure:${created.length}:${attached.error}`);
    }
    created.push(attached.value);
    onProgress?.({ done: created.length, total: segments.length });
  }

  if (piece.fileOrganization !== 'distributed') {
    await deps.pieceRepo.update(organizationId, input.pieceId, {
      title: piece.title,
      categoryId: piece.categoryId,
      composer: piece.composer,
      description: piece.description,
      notes: piece.notes,
      aliases: piece.aliases,
      fileOrganization: 'distributed',
      themeIds: piece.themes.map((theme) => theme.id),
    });
  }

  let sourceRemoved = false;
  if (input.removeSource) {
    const removed = await removePieceFile(
      deps.pieceRepo,
      deps.fileRepo,
      deps.fileStorage,
      organizationId,
      input.pieceId,
      source.id,
    );
    sourceRemoved = removed.ok;
  }

  return Result.ok({ created, sourceRemoved });
}
