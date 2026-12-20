import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ReaderLayout } from '@kairos/ui/ReaderLayout';
import { useLibrary } from '../app/library-context';
import { loadScore, type ScoreContent } from './load-score';
import { ScoreView } from './ScoreView';

type LoadState =
  | { status: 'loading' | 'failed' }
  | { status: 'ready'; url: string; content: ScoreContent };

export function ScorePage() {
  const { fileId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const library = useLibrary();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    setState({ status: 'loading' });

    async function load() {
      const { pdf, content } = await loadScore(library, fileId);
      if (!cancelled) {
        url = URL.createObjectURL(pdf);
        setState({ status: 'ready', url, content });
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
  }, [fileId, library]);

  const initialPage = Number.parseInt(searchParams.get('pagina') ?? '', 10) || undefined;
  const score = state.status === 'ready' ? state.content.score : null;

  return (
    <ReaderLayout
      title={score?.title}
      subtitle={(score && score.scoreCount > 1 ? score.fileTitle : score?.composer) ?? undefined}
      backTo={score ? `/repertorio/${score.pieceId}` : '/repertorio'}
    >
      {state.status === 'ready' ? (
        <ScoreView key={state.url} url={state.url} content={state.content} initialPage={initialPage} />
      ) : state.status === 'failed' ? (
        <p className="p-4 text-sm text-red-600">Não foi possível abrir esta partitura.</p>
      ) : null}
    </ReaderLayout>
  );
}
