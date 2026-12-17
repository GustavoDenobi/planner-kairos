/**
 * Separação de um PDF com várias partes (uma após a outra) em um arquivo por parte.
 * A IA sugere os trechos; o administrador revisa e o app recorta o PDF.
 */

export type PartSplitSegment = {
  label: string;
  /** Página inicial no PDF (1 = primeira página do arquivo). */
  startPage: number;
  /** Página final, inclusiva. */
  endPage: number;
  partId: string | null;
  partDivisionId: string | null;
};

export type PartSplitError =
  | 'no_segments'
  | 'empty_label'
  | 'invalid_range'
  | 'overlapping_ranges'
  | 'single_segment_whole_file';

export const PART_SPLIT_LABEL_MAX_LENGTH = 120;

/**
 * Ajusta a sugestão ao número real de páginas: descarta trechos fora do arquivo,
 * corta o que passa do fim e resolve sobreposições mantendo o trecho anterior.
 */
export function normalizePartSplitSegments(
  segments: readonly PartSplitSegment[],
  pageCount: number,
): PartSplitSegment[] {
  const sorted = segments
    .filter((segment) => segment.startPage >= 1 && segment.startPage <= pageCount)
    .map((segment) => ({
      ...segment,
      label: segment.label.trim().slice(0, PART_SPLIT_LABEL_MAX_LENGTH),
      endPage: Math.min(Math.max(segment.endPage, segment.startPage), pageCount),
    }))
    .sort((left, right) => left.startPage - right.startPage);

  const result: PartSplitSegment[] = [];
  for (const segment of sorted) {
    const previous = result[result.length - 1];
    if (previous && segment.startPage <= previous.endPage) {
      if (segment.endPage <= previous.endPage) {
        continue;
      }
      result.push({ ...segment, startPage: previous.endPage + 1 });
      continue;
    }
    result.push(segment);
  }
  return result;
}

/** Valida os trechos revisados antes de recortar o PDF. */
export function validatePartSplitSegments(
  segments: readonly PartSplitSegment[],
  pageCount: number,
): PartSplitError | null {
  if (segments.length === 0) {
    return 'no_segments';
  }
  const sorted = [...segments].sort((left, right) => left.startPage - right.startPage);
  for (let index = 0; index < sorted.length; index += 1) {
    const segment = sorted[index];
    if (!segment.label.trim()) {
      return 'empty_label';
    }
    if (
      !Number.isInteger(segment.startPage) ||
      !Number.isInteger(segment.endPage) ||
      segment.startPage < 1 ||
      segment.endPage < segment.startPage ||
      segment.endPage > pageCount
    ) {
      return 'invalid_range';
    }
    const previous = sorted[index - 1];
    if (previous && segment.startPage <= previous.endPage) {
      return 'overlapping_ranges';
    }
  }
  if (sorted.length === 1 && sorted[0].startPage === 1 && sorted[0].endPage === pageCount) {
    return 'single_segment_whole_file';
  }
  return null;
}

/** Índices (base 0) das páginas de um trecho, para o recorte do PDF. */
export function partSplitPageIndexes(segment: PartSplitSegment): number[] {
  return Array.from(
    { length: segment.endPage - segment.startPage + 1 },
    (_, offset) => segment.startPage - 1 + offset,
  );
}

/** Páginas do arquivo que nenhum trecho cobre (ficam de fora da separação). */
export function partSplitUncoveredPages(
  segments: readonly PartSplitSegment[],
  pageCount: number,
): number[] {
  const covered = new Set<number>();
  for (const segment of segments) {
    for (let page = segment.startPage; page <= segment.endPage; page += 1) {
      covered.add(page);
    }
  }
  return Array.from({ length: pageCount }, (_, index) => index + 1).filter(
    (page) => !covered.has(page),
  );
}

/** Nome do arquivo PDF de um trecho (sem caracteres inválidos em nomes de arquivo). */
export function partSplitFileName(label: string): string {
  const safe = label
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${safe || 'parte'}.pdf`;
}
