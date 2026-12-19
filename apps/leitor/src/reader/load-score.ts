import type { ScoreAnnotation, ScoreShortcut, ScoreTocEntry } from '@kairos/reader/format';
import type { Library } from '../data/library';
import { isScoreFile, type PieceFile, type Score } from '../data/repertoire';

/** Tudo o que o leitor precisa, além do PDF, para abrir uma partitura. */
export type ScoreContent = {
  score: Score;
  annotations: ScoreAnnotation[];
  tocEntries: ScoreTocEntry[];
  shortcuts: ScoreShortcut[];
  audios: PieceFile[];
};

export async function loadScore(
  { navigation, repertoire }: Pick<Library, 'navigation' | 'repertoire'>,
  fileId: string,
): Promise<{ pdf: Blob; content: ScoreContent }> {
  const score = await repertoire.getScore(fileId);
  if (!score) {
    throw new Error('score_not_found');
  }
  const [pdf, annotations, tocEntries, shortcuts, piece] = await Promise.all([
    repertoire.readFile(score),
    repertoire.listAnnotations(fileId),
    navigation.toc.list(fileId),
    navigation.shortcuts.list(fileId),
    repertoire.getPiece(score.pieceId),
  ]);
  const audios = piece?.files.filter((file) => !isScoreFile(file)) ?? [];
  return { pdf, content: { score, annotations, tocEntries, shortcuts, audios } };
}
