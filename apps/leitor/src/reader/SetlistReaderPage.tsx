import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { openPdfDocument } from '@kairos/reader/render';
import {
  continueSetlist,
  SetlistHeading,
  SetlistItemsButton,
  SetlistItemsModal,
  SetlistPosition,
  type SetlistNavigation,
} from '@kairos/reader/setlist';
import { isNextPageKey, isPrevPageKey } from '@kairos/reader/ui';
import { ReaderLayout } from '@kairos/ui/ReaderLayout';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useLibrary } from '../app/library-context';
import type { Setlist } from '../data/setlists';
import { itemSegment } from '../pages/setlist-labels';
import { useCategories } from '../pages/useCategories';
import { loadScore, type ScoreContent } from './load-score';
import { ScoreView } from './ScoreView';

type Direction = 'next' | 'prev';
/** `entry`: chegou virando a página, e não por um botão. */
type ItemLocationState = { entry?: Direction } | null;

type OpenScore = { url: string; pdf: PDFDocumentProxy; content: ScoreContent };
type Shown = {
  /** Muda a cada item aberto: o mesmo item pode ser reaberto em outra página. */
  key: number;
  setlist: Setlist;
  index: number;
  entry?: Direction;
  /** `null`: este item não abriu, mas ainda dá para ir para os outros. */
  score: OpenScore | null;
};

async function closeScore(score: OpenScore | null) {
  if (score) {
    URL.revokeObjectURL(score.url);
    await score.pdf.loadingTask.destroy();
  }
}

/** Sem a partitura não há leitor: o teclado e o pedal ainda passam para a obra vizinha. */
function UnavailableScore({ setlist }: { setlist: SetlistNavigation }) {
  const setlistRef = useRef(setlist);
  setlistRef.current = setlist;
  useEffect(() => {
    function handleKeyDown({ key }: KeyboardEvent) {
      if (isNextPageKey(key)) {
        continueSetlist(setlistRef.current, 'next');
      } else if (isPrevPageKey(key)) {
        continueSetlist(setlistRef.current, 'prev');
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  return <p className="p-4 text-sm text-red-600">Não foi possível abrir esta partitura.</p>;
}

/** Toca um setlist em sequência: depois da última página vem a próxima obra. */
export function SetlistReaderPage() {
  const { setlistId = '', position = '1' } = useParams();
  const library = useLibrary();
  const { categories } = useCategories();
  const navigate = useNavigate();
  const location = useLocation();
  const entry = (location.state as ItemLocationState)?.entry;
  const [shown, setShown] = useState<Shown | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [itemsOpen, setItemsOpen] = useState(false);
  const fullscreenRef = useRef(false);
  const flushRef = useRef<() => void>(() => {});
  const nextKeyRef = useRef(0);
  useLoadingBar('setlist', status === 'loading');

  // A obra atual fica na tela até a próxima estar pronta.
  useEffect(() => {
    let cancelled = false;
    // Dois itens podem ser da mesma partitura: grava antes de ler as anotações dela.
    flushRef.current();
    setStatus('loading');

    async function load() {
      const setlist = await library.setlists.get(setlistId);
      if (!setlist) {
        throw new Error('setlist_not_found');
      }
      const index = Math.min(Math.max(Number(position) || 1, 1), setlist.items.length) - 1;
      const item = setlist.items[index];
      let score: OpenScore | null = null;
      if (item) {
        try {
          const { pdf: blob, content } = await loadScore(library, item.fileId);
          const pdf = await openPdfDocument({ data: await blob.arrayBuffer() }).promise;
          score = { url: URL.createObjectURL(blob), pdf, content };
        } catch (error) {
          console.error('Falha ao abrir a partitura do setlist', error);
        }
      }
      if (cancelled) {
        await closeScore(score);
        return;
      }
      nextKeyRef.current += 1;
      setShown({ key: nextKeyRef.current, setlist, index, entry, score });
      setStatus('ready');
    }

    load().catch((error: unknown) => {
      console.error('Falha ao abrir o setlist', error);
      if (!cancelled) {
        setStatus('failed');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [entry, library, position, setlistId]);

  const score = shown?.score ?? null;
  useEffect(() => () => void closeScore(score), [score]);

  const backTo = `/setlist/${setlistId}`;
  const items = shown?.setlist.items ?? [];
  const index = shown?.index ?? 0;
  const item = items[index];

  function goTo(target: number, direction?: Direction) {
    const state: ItemLocationState = direction ? { entry: direction } : null;
    navigate(`${backTo}/leitor/${target + 1}`, { replace: true, state });
  }

  const navigation: SetlistNavigation | null =
    shown && item
      ? {
          name: shown.setlist.name,
          onOpenItems: () => setItemsOpen(true),
          pieceTitle: item.pieceTitle,
          partLabel: item.fileTitle,
          fileTitle: item.fileTitle,
          segment: itemSegment(item),
          observation: item.notes,
          currentIndex: index,
          totalItems: items.length,
          canGoPrevious: index > 0,
          canGoNext: index < items.length - 1,
          onPreviousItem: () => goTo(index - 1),
          onGoNextItem: () => goTo(index + 1),
          onContinueToPreviousItem: () => goTo(index - 1, 'prev'),
          onContinueToNextItem: () => goTo(index + 1, 'next'),
        }
      : null;

  return (
    <ReaderLayout
      title={shown?.setlist.name}
      backTo={backTo}
      leadingActions={
        navigation ? (
          <>
            <SetlistItemsButton name={navigation.name} onClick={() => setItemsOpen(true)} />
            <SetlistPosition index={index} total={items.length} />
          </>
        ) : null
      }
      centerContent={navigation ? <SetlistHeading setlist={navigation} /> : undefined}
    >
      {status === 'failed' ? (
        <p className="p-4 text-sm text-red-600">Não foi possível abrir este setlist.</p>
      ) : !shown ? null : !navigation || !item ? (
        <p className="p-4 text-sm text-muted">Nenhuma partitura no setlist.</p>
      ) : !score ? (
        <UnavailableScore setlist={navigation} />
      ) : (
        <ScoreView
          key={shown.key}
          url={score.url}
          content={score.content}
          setlist={{
            navigation,
            pdf: score.pdf,
            initialPage:
              shown.entry === 'prev'
                ? Math.min(item.endPage ?? score.pdf.numPages, score.pdf.numPages)
                : (item.startPage ?? 1),
            entryDirection: shown.entry,
            pageRange:
              item.startPage === null ? null : { start: item.startPage, end: item.endPage },
            fullscreenRef,
            flushRef,
          }}
        />
      )}
      {shown ? (
        <SetlistItemsModal
          open={itemsOpen}
          onClose={() => setItemsOpen(false)}
          name={shown.setlist.name}
          items={items.map((entryItem) => {
            const category = categories?.find(({ id }) => id === entryItem.categoryId);
            return {
              id: entryItem.id,
              fileTitle: entryItem.fileTitle,
              pieceTitle: entryItem.pieceTitle,
              detail: [itemSegment(entryItem), entryItem.notes].filter(Boolean).join(' · '),
              category: category && {
                name: category.name,
                color: category.color,
                slug: category.name,
              },
            };
          })}
          currentIndex={index}
          onSelect={(target) => {
            setItemsOpen(false);
            goTo(target);
          }}
        />
      ) : null}
    </ReaderLayout>
  );
}
