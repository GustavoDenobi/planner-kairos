import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { ScoreAnnotation, ScoreShortcut, ScoreTocEntry } from '@kairos/reader/format';
import { ReaderLayout } from '@kairos/ui/ReaderLayout';
import { useLibrary } from '../app/library-context';
import { isScoreFile, type PieceFile, type Score } from '../data/repertoire';
import { ScoreView } from './ScoreView';

/** Tudo o que o leitor precisa para abrir uma partitura. */
export type ScoreContent = {
  score: Score;
  annotations: ScoreAnnotation[];
  tocEntries: ScoreTocEntry[];
  shortcuts: ScoreShortcut[];
  audios: PieceFile[];
};

type LoadState =
  | { status: 'loading' | 'failed' }
  | { status: 'ready'; url: string; content: ScoreContent };

export function ScorePage() {
  const { fileId = '' } = useParams();
  const { repertoire, navigation } = useLibrary();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    setState({ status: 'loading' });

    async function load() {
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
      if (!cancelled) {
        url = URL.createObjectURL(pdf);
        setState({
          status: 'ready',
          url,
          content: { score, annotations, tocEntries, shortcuts, audios },
        });
      }
    }

    load().catch((error: unknown) => {
      console.error('Falha ao abrir a partitura', error);
      if (!cancelled) {
        setState({ status: 'failed' });
      }
    });

    return () => {
      cancelled = true;
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [fileId, navigation, repertoire]);

  const score = state.status === 'ready' ? state.content.score : null;

  return (
    <ReaderLayout
      title={score?.title}
      subtitle={(score && score.scoreCount > 1 ? score.fileTitle : score?.composer) ?? undefined}
      backTo={score ? `/repertorio/${score.pieceId}` : '/repertorio'}
    >
      {state.status === 'ready' ? (
        <ScoreView key={state.url} url={state.url} content={state.content} />
      ) : state.status === 'failed' ? (
        <p className="p-4 text-sm text-red-600">Não foi possível abrir esta partitura.</p>
      ) : null}
    </ReaderLayout>
  );
}
