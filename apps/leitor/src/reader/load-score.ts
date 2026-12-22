import type { ScoreAnnotation, ScoreTocEntry } from '@kairos/reader/format';
import type { MeasureLayout } from '@kairos/reader/measures/layout';
import type { Library } from '../data/library';
import { isScoreFile, type PieceFile, type Score } from '../data/repertoire';

/** Tudo o que o leitor precisa, além do PDF, para abrir uma partitura. */
export type ScoreContent = {
  score: Score;
  annotations: ScoreAnnotation[];
  tocEntries: ScoreTocEntry[];
  measureLayout: MeasureLayout;
  audios: PieceFile[];
};

export async function loadScore(
  {
    measureLayouts,
    navigation,
    repertoire,
  }: Pick<Library, 'measureLayouts' | 'navigation' | 'repertoire'>,
  fileId: string,
): Promise<{ pdf: Blob; content: ScoreContent }> {
  const score = await repertoire.getScore(fileId);
  if (!score) {
    throw new Error('score_not_found');
  }
  const [pdf, annotations, tocEntries, measureLayout, piece] = await Promise.all([
    repertoire.readFile(score),
    repertoire.listAnnotations(fileId),
    navigation.toc.list(fileId),
    measureLayouts.get(fileId),
    repertoire.getPiece(score.pieceId),
  ]);
  const audios = piece?.files.filter((file) => !isScoreFile(file)) ?? [];
  return {
    pdf,
    content: { score, annotations, tocEntries, measureLayout, audios },
  };
}
