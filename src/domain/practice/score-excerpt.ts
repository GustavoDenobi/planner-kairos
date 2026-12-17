import type { ScoreExcerpt } from '@/domain/repertoire';
import type { PracticeTaskLocation, PracticeTaskLocationInput } from './practice-task';

/** Trecho da tarefa no formato comum à programação do evento. */
export function practiceTaskExcerpt(
  pieceFileId: string,
  location: PracticeTaskLocation | PracticeTaskLocationInput,
): ScoreExcerpt {
  if (location.kind === 'toc') {
    return {
      pieceFileId,
      tocEntryId: location.tocEntryId,
      startPage: 'page' in location ? location.page : null,
      endPage: null,
    };
  }
  if (location.kind === 'point') {
    return { pieceFileId, tocEntryId: null, startPage: location.page, endPage: location.endPage ?? null };
  }
  return { pieceFileId, tocEntryId: null, startPage: null, endPage: null };
}
