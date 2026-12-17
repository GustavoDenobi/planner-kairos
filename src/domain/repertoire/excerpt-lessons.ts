import { buildLessonSequence, lessonKey, type LessonUnit, type PieceLessonRelease } from './lesson-release';
import type { GroupFileAccessSettings } from '@/domain/ensemble';
import {
  musiciansWithoutPieceAccess,
  type MusicianFileAccessSubject,
  type PieceFileAccessSettings,
} from './file-access';
import type { PieceFile, PieceFilePartLink, PieceFileWithLinks } from './piece-file';
import type { PieceFileTocEntry } from './piece-file-toc-entry';

/**
 * Trecho de uma partitura, como a programação do evento e a tarefa de estudo
 * o guardam: a partitura inteira, um item do sumário ou um intervalo de páginas.
 */
export type ScoreExcerpt = {
  pieceFileId: string;
  tocEntryId: string | null;
  /** Nulo com `endPage` nulo: partitura inteira. */
  startPage: number | null;
  /** Nulo: só a página inicial (onde o aluno abre). */
  endPage: number | null;
};

type ExcerptFile = Pick<PieceFile, 'id' | 'kind' | 'sortOrder' | 'title'>;
type ExcerptTocEntry = Pick<
  PieceFileTocEntry,
  'id' | 'pieceFileId' | 'label' | 'sortOrder' | 'targetPageNumber' | 'endPageNumber'
>;

type ExcerptRelease = Pick<
  PieceLessonRelease,
  'pieceFileId' | 'tocEntryId' | 'musicianId' | 'groupId'
>;

/** Lições (liberação gradual) da partitura do trecho, na ordem. */
export function excerptFileLessons(
  file: ExcerptFile,
  tocEntries: readonly ExcerptTocEntry[],
): LessonUnit[] {
  return buildLessonSequence(
    [file],
    tocEntries.filter((entry) => entry.pieceFileId === file.id),
  );
}

function coversPage(lesson: LessonUnit, page: number): boolean {
  if (lesson.startPage === null) {
    return true;
  }
  return lesson.startPage <= page && (lesson.endPage === null || page <= lesson.endPage);
}

/** Páginas do trecho que dependem de liberação (fora de lição ficam abertas). */
function excerptPages(lessons: readonly LessonUnit[], excerpt: ScoreExcerpt): number[] {
  const lastLessonPage = lessons.reduce(
    (max, lesson) => Math.max(max, lesson.endPage ?? lesson.startPage ?? 1),
    1,
  );
  const start = excerpt.startPage ?? 1;
  const end =
    excerpt.endPage ??
    (excerpt.startPage === null ? lastLessonPage : excerpt.startPage);
  const pages: number[] = [];
  for (let page = start; page <= Math.max(start, end); page += 1) {
    pages.push(page);
  }
  return pages;
}

/**
 * Lições que o músico ainda precisa ter liberadas para abrir o trecho todo.
 * Mesma regra do leitor: uma página fica aberta se nenhuma lição a cobre ou se
 * alguma das lições que a cobrem foi liberada para o músico ou um grupo dele.
 * Lista vazia: o trecho está aberto para ele.
 */
export function lockedExcerptLessons(input: {
  lessons: readonly LessonUnit[];
  excerpt: ScoreExcerpt;
  releases: readonly ExcerptRelease[];
  musicianId: string;
  groupIds: readonly string[];
}): LessonUnit[] {
  const { lessons, excerpt } = input;
  if (lessons.length === 0) {
    return [];
  }
  const groups = new Set(input.groupIds);
  const released = new Set(
    input.releases
      .filter(
        (release) =>
          release.musicianId === input.musicianId ||
          (release.groupId !== null && groups.has(release.groupId)),
      )
      .map(lessonKey),
  );
  const isReleased = (lesson: LessonUnit) => released.has(lessonKey(lesson));

  // Item do sumário: a lição é o próprio item.
  if (excerpt.tocEntryId) {
    const lesson = lessons.find((item) => item.tocEntryId === excerpt.tocEntryId);
    if (lesson) {
      return isReleased(lesson) ? [] : [lesson];
    }
  }

  const missing = new Map<string, LessonUnit>();
  for (const page of excerptPages(lessons, excerpt)) {
    const covering = lessons.filter((lesson) => coversPage(lesson, page));
    if (covering.length === 0 || covering.some(isReleased)) {
      continue;
    }
    for (const lesson of covering) {
      missing.set(lessonKey(lesson), lesson);
    }
  }
  return [...missing.values()].sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------------------
// Quem não chega aos trechos escolhidos (programação do evento e tarefa)
// ---------------------------------------------------------------------------

export type ExcerptBlockReason = 'not_shared' | 'other_part' | 'lesson_locked';

export type ExcerptBlockedMusician = {
  musicianId: string;
  musicianName: string;
  /**
   * not_shared: a obra não foi compartilhada com o músico (nem com um grupo dele).
   * other_part: compartilhada, mas a obra ou a partitura é de outra parte.
   * lesson_locked: liberação gradual, há lição do trecho ainda não liberada.
   */
  reason: ExcerptBlockReason;
  /** Em lesson_locked: as lições a liberar para ele. */
  lessons: LessonUnit[];
};

type ExcerptPiece = {
  files: PieceFileWithLinks[];
  groups: Array<{ id: string }>;
  musicians: Array<{ id: string }>;
  partLinks?: PieceFilePartLink[];
  fileAccessScope: PieceFileAccessSettings['fileAccessScope'];
  allowFileDownload: PieceFileAccessSettings['allowFileDownload'];
  audioAccessScope: PieceFileAccessSettings['audioAccessScope'];
  audioAllowDownload: PieceFileAccessSettings['audioAllowDownload'];
  gradualRelease: { enabled: boolean };
};

/**
 * Músicos que não chegariam aos trechos escolhidos de uma obra, com o motivo.
 * Sem trechos, confere só a obra. As lições só contam com a liberação gradual
 * ligada e quando `tocEntriesByFileId`/`releases` foram carregados.
 */
export function musiciansBlockedFromExcerpts(input: {
  piece: ExcerptPiece;
  excerpts: readonly ScoreExcerpt[];
  groupSettingsById: Map<string, GroupFileAccessSettings>;
  musicians: MusicianFileAccessSubject[];
  tocEntriesByFileId?: Map<string, readonly ExcerptTocEntry[]>;
  releases?: readonly ExcerptRelease[];
}): ExcerptBlockedMusician[] {
  const { piece, excerpts } = input;
  const pieceGroupIds = piece.groups.map((group) => group.id);
  const pieceMusicianIds = piece.musicians.map((musician) => musician.id);
  const pieceGroups = new Set(pieceGroupIds);

  const noAccess = musiciansWithoutPieceAccess({
    pieceGroupIds,
    pieceMusicianIds,
    piecePartLinks: piece.partLinks ?? [],
    pieceSettings: {
      fileAccessScope: piece.fileAccessScope,
      allowFileDownload: piece.allowFileDownload,
      audioAccessScope: piece.audioAccessScope,
      audioAllowDownload: piece.audioAllowDownload,
    },
    groupSettingsById: input.groupSettingsById,
    files: piece.files,
    unitFileIds: [...new Set(excerpts.map((excerpt) => excerpt.pieceFileId))],
    musicians: input.musicians,
  });
  const noAccessIds = new Set(noAccess.map((musician) => musician.musicianId));
  const subjectsById = new Map(input.musicians.map((musician) => [musician.musicianId, musician]));

  const blocked: ExcerptBlockedMusician[] = noAccess.map((musician) => {
    const subject = subjectsById.get(musician.musicianId);
    const shared =
      pieceMusicianIds.includes(musician.musicianId) ||
      (subject?.assignments ?? []).some((assignment) => pieceGroups.has(assignment.groupId));
    return { ...musician, reason: shared ? 'other_part' : 'not_shared', lessons: [] };
  });

  if (piece.gradualRelease.enabled && input.tocEntriesByFileId && input.releases) {
    const scoreFiles = new Map(
      piece.files.filter((file) => file.kind === 'score').map((file) => [file.id, file]),
    );
    const lessonsByFileId = new Map<string, LessonUnit[]>();
    for (const excerpt of excerpts) {
      const file = scoreFiles.get(excerpt.pieceFileId);
      if (file && !lessonsByFileId.has(file.id)) {
        lessonsByFileId.set(
          file.id,
          excerptFileLessons(file, input.tocEntriesByFileId.get(file.id) ?? []),
        );
      }
    }

    for (const subject of input.musicians) {
      if (noAccessIds.has(subject.musicianId)) {
        continue;
      }
      const groupIds = subject.assignments.map((assignment) => assignment.groupId);
      const missing = new Map<string, LessonUnit>();
      for (const excerpt of excerpts) {
        for (const lesson of lockedExcerptLessons({
          lessons: lessonsByFileId.get(excerpt.pieceFileId) ?? [],
          excerpt,
          releases: input.releases,
          musicianId: subject.musicianId,
          groupIds,
        })) {
          missing.set(lessonKey(lesson), lesson);
        }
      }
      if (missing.size > 0) {
        blocked.push({
          musicianId: subject.musicianId,
          musicianName: subject.musicianName,
          reason: 'lesson_locked',
          lessons: [...missing.values()],
        });
      }
    }
  }

  return blocked.sort((left, right) =>
    left.musicianName.localeCompare(right.musicianName, 'pt-BR', { sensitivity: 'base' }),
  );
}
