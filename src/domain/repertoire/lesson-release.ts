import type { PieceFile } from './piece-file';
import type { PieceFileTocEntry } from './piece-file-toc-entry';

/**
 * Liberação gradual de lições (content dripping) em métodos.
 *
 * A sequência de lições de uma obra é: para cada partitura (na ordem dos
 * arquivos), cada entrada do sumário é uma lição; uma partitura sem sumário
 * conta como uma lição inteira. O professor libera cada lição para um aluno ou
 * para um grupo; o aluno tem a lição se ela foi liberada para ele ou para um
 * dos grupos dele.
 */

export type GradualReleaseSettings = {
  enabled: boolean;
  /** Esconde do aluno, nas listagens, as partituras ainda sem lição liberada. */
  hideLocked: boolean;
};

export const DEFAULT_GRADUAL_RELEASE_SETTINGS: GradualReleaseSettings = {
  enabled: false,
  hideLocked: false,
};

export type LessonUnit = {
  /** Posição 0-based na sequência da obra. */
  index: number;
  pieceFileId: string;
  /** Entrada do sumário; null quando a lição é a partitura inteira. */
  tocEntryId: string | null;
  label: string;
  /** Primeira página (1-based); null quando a lição é a partitura inteira. */
  startPage: number | null;
  /**
   * Última página (inclusive). null = até o fim do PDF (ou a partitura
   * inteira, se startPage também for null).
   */
  endPage: number | null;
};

export type PieceLessonReleaseTarget =
  | { kind: 'musician'; musicianId: string }
  | { kind: 'group'; groupId: string };

export type LessonRef = {
  pieceFileId: string;
  tocEntryId: string | null;
};

export type PieceLessonRelease = LessonRef & {
  id: string;
  organizationId: string;
  pieceId: string;
  musicianId: string | null;
  groupId: string | null;
  releasedBy: string | null;
  releasedAt: string;
};

/** Chave estável de uma lição (arquivo + entrada do sumário). */
export function lessonKey(lesson: LessonRef): string {
  return `${lesson.pieceFileId}:${lesson.tocEntryId ?? ''}`;
}

type LessonFile = Pick<PieceFile, 'id' | 'kind' | 'sortOrder' | 'title'>;
type LessonTocEntry = Pick<
  PieceFileTocEntry,
  'id' | 'pieceFileId' | 'label' | 'sortOrder' | 'targetPageNumber' | 'endPageNumber'
>;

function compareFiles(left: LessonFile, right: LessonFile): number {
  if (left.sortOrder !== right.sortOrder) {
    return left.sortOrder - right.sortOrder;
  }
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

/**
 * Página final de cada entrada: a informada, ou a anterior ao início da
 * próxima entrada (por página), ou o fim do PDF (null).
 */
function resolveEntryEndPages(entries: LessonTocEntry[]): Map<string, number | null> {
  const byStart = [...entries].sort((a, b) => a.targetPageNumber - b.targetPageNumber);
  const result = new Map<string, number | null>();
  for (const entry of entries) {
    if (entry.endPageNumber != null) {
      result.set(entry.id, entry.endPageNumber);
      continue;
    }
    const next = byStart.find((other) => other.targetPageNumber > entry.targetPageNumber);
    result.set(entry.id, next ? next.targetPageNumber - 1 : null);
  }
  return result;
}

export function buildLessonSequence(
  files: readonly LessonFile[],
  tocEntries: readonly LessonTocEntry[],
): LessonUnit[] {
  const scoreFiles = files.filter((file) => file.kind === 'score').sort(compareFiles);
  const lessons: LessonUnit[] = [];

  for (const file of scoreFiles) {
    const entries = tocEntries
      .filter((entry) => entry.pieceFileId === file.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    if (entries.length === 0) {
      lessons.push({
        index: lessons.length,
        pieceFileId: file.id,
        tocEntryId: null,
        label: file.title,
        startPage: null,
        endPage: null,
      });
      continue;
    }

    const endPages = resolveEntryEndPages(entries);
    for (const entry of entries) {
      lessons.push({
        index: lessons.length,
        pieceFileId: file.id,
        tocEntryId: entry.id,
        label: entry.label,
        startPage: entry.targetPageNumber,
        endPage: endPages.get(entry.id) ?? null,
      });
    }
  }

  return lessons;
}

export type LessonGate = {
  lessons: LessonUnit[];
  /** Chaves (`lessonKey`) das lições liberadas para o usuário. */
  releasedKeys: string[];
};

export function buildLessonGate(
  lessons: LessonUnit[],
  releases: readonly LessonRef[],
): LessonGate {
  return { lessons, releasedKeys: [...new Set(releases.map(lessonKey))] };
}

export function isLessonReleased(lesson: LessonRef, gate: Pick<LessonGate, 'releasedKeys'>): boolean {
  return gate.releasedKeys.includes(lessonKey(lesson));
}

export function releaseMatchesTarget(
  release: Pick<PieceLessonRelease, 'musicianId' | 'groupId'>,
  target: PieceLessonReleaseTarget,
): boolean {
  return target.kind === 'musician'
    ? release.musicianId === target.musicianId
    : release.groupId === target.groupId;
}

export type LessonReleaseSummary = {
  released: number;
  total: number;
  lastReleasedAt: string | null;
};

/** Resumo do que um aluno/grupo tem liberado (só lições que ainda existem). */
export function summarizeLessonReleases(
  lessons: readonly LessonUnit[],
  releases: readonly Pick<PieceLessonRelease, 'pieceFileId' | 'tocEntryId' | 'releasedAt'>[],
): LessonReleaseSummary {
  const keys = new Set(lessons.map(lessonKey));
  const relevant = releases.filter((release) => keys.has(lessonKey(release)));
  const released = new Set(relevant.map(lessonKey)).size;
  const lastReleasedAt = relevant.reduce<string | null>(
    (latest, release) => (!latest || release.releasedAt > latest ? release.releasedAt : latest),
    null,
  );
  return { released, total: lessons.length, lastReleasedAt };
}

function lessonPages(lesson: LessonUnit, numPages: number): number[] {
  const start = lesson.startPage ?? 1;
  const end = Math.min(lesson.endPage ?? numPages, numPages);
  const pages: number[] = [];
  for (let page = start; page <= end; page += 1) {
    pages.push(page);
  }
  return pages;
}

/**
 * Páginas bloqueadas de uma partitura: as cobertas por lições não liberadas,
 * exceto as que também pertencem a uma lição liberada. Páginas fora de
 * qualquer lição (capa, introdução) ficam abertas.
 */
export function lockedPagesForFile(
  gate: LessonGate,
  pieceFileId: string,
  numPages: number,
): Set<number> {
  const locked = new Set<number>();
  const released = new Set<number>();

  for (const lesson of gate.lessons) {
    if (lesson.pieceFileId !== pieceFileId) {
      continue;
    }
    const target = isLessonReleased(lesson, gate) ? released : locked;
    for (const page of lessonPages(lesson, numPages)) {
      target.add(page);
    }
  }

  for (const page of released) {
    locked.delete(page);
  }
  return locked;
}

export function lockedTocEntryIds(gate: LessonGate): Set<string> {
  const ids = new Set<string>();
  for (const lesson of gate.lessons) {
    if (lesson.tocEntryId && !isLessonReleased(lesson, gate)) {
      ids.add(lesson.tocEntryId);
    }
  }
  return ids;
}

/** Partitura sem sumário e ainda não liberada: não abre (o storage também bloqueia). */
export function isFileFullyLocked(gate: LessonGate, pieceFileId: string): boolean {
  const fileLessons = gate.lessons.filter((lesson) => lesson.pieceFileId === pieceFileId);
  if (fileLessons.length !== 1 || fileLessons[0].tocEntryId !== null) {
    return false;
  }
  return !isLessonReleased(fileLessons[0], gate);
}

/** Quantas lições da partitura estão liberadas, para o rótulo na lista de arquivos. */
export function fileLessonProgress(
  gate: LessonGate,
  pieceFileId: string,
): { released: number; total: number } {
  const fileLessons = gate.lessons.filter((lesson) => lesson.pieceFileId === pieceFileId);
  return {
    released: fileLessons.filter((lesson) => isLessonReleased(lesson, gate)).length,
    total: fileLessons.length,
  };
}
