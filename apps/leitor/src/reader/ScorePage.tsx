import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { ScoreAnnotation } from '@kairos/reader/format';
import { ReaderLayout } from '@kairos/ui/ReaderLayout';
import { useLibrary } from '../app/library-context';
import type { Score } from '../data/repertoire';
import { ScoreView } from './ScoreView';

type LoadState =
  | { status: 'loading' | 'failed' }
  | { status: 'ready'; score: Score; url: string; annotations: ScoreAnnotation[] };

export function ScorePage() {
  const { fileId = '' } = useParams();
  const { repertoire } = useLibrary();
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
      const [pdf, annotations] = await Promise.all([
        repertoire.readFile(score),
        repertoire.listAnnotations(fileId),
      ]);
      if (!cancelled) {
        url = URL.createObjectURL(pdf);
        setState({ status: 'ready', score, url, annotations });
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
  }, [fileId, repertoire]);

  const score = state.status === 'ready' ? state.score : null;

  return (
    <ReaderLayout
      title={score?.title}
      subtitle={(score && score.fileCount > 1 ? score.fileTitle : score?.composer) ?? undefined}
      backTo={score ? `/repertorio/${score.pieceId}` : '/repertorio'}
    >
      {state.status === 'ready' ? (
        <ScoreView
          key={state.url}
          score={state.score}
          url={state.url}
          initialAnnotations={state.annotations}
        />
      ) : state.status === 'failed' ? (
        <p className="p-4 text-sm text-red-600">Não foi possível abrir esta partitura.</p>
      ) : null}
    </ReaderLayout>
  );
}
