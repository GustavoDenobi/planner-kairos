import { useCallback, useMemo, useState } from 'react';
import type {
  ScoreAnnotation,
  ScoreTocEntry,
  ScoreTocEntryInput,
} from '../format';
import type { ScoreReaderController } from '../ui';
import type { TocPickResult } from './ScoreTocEditor';

/** O que o leitor precisa ter para ir até um ponto da partitura. */
type Reader<T extends ScoreAnnotation> = Pick<
  ScoreReaderController<T>,
  'isAnnotating' | 'currentPage' | 'flush' | 'viewport'
>;

/** Onde o app guarda os itens. `null` quer dizer que não deu para gravar. */
export type ScoreNavigationStore<Item, Input> = {
  create: (input: Input) => Promise<Item | null>;
  update: (id: string, input: Partial<Input>) => Promise<unknown>;
  delete: (id: string) => Promise<void>;
  reorder: (orderedIds: string[]) => Promise<unknown>;
};

export type ScoreTocStore = ScoreNavigationStore<ScoreTocEntry, ScoreTocEntryInput>;

type UseScoreNavigationOptions = {
  tocEntries: readonly ScoreTocEntry[];
  /** Sem o armazenamento, o usuário só consulta. */
  tocStore?: ScoreTocStore | null;
  initialTocEditorOpen?: boolean;
};

const bySortOrder = (a: { sortOrder: number }, b: { sortOrder: number }) =>
  a.sortOrder - b.sortOrder;

/**
 * Sumário do leitor. Chame antes de `useScoreReader` e passe a ele
 * `interactionLocked: navigation.isPicking` e `navigation.handleKey`.
 */
export function useScoreNavigation({
  tocEntries,
  tocStore = null,
  initialTocEditorOpen = false,
}: UseScoreNavigationOptions) {
  const [tocPanelOpen, setTocPanelOpen] = useState(false);
  const [tocEditorOpen, setTocEditorOpen] = useState(initialTocEditorOpen);
  const [tocPickActive, setTocPickActive] = useState(false);
  const [tocPickResult, setTocPickResult] = useState<TocPickResult | null>(null);
  const isPicking = tocPickActive;
  const sortedTocEntries = useMemo(() => [...tocEntries].sort(bySortOrder), [tocEntries]);

  const cancelPick = useCallback(() => setTocPickActive(false), []);

  const pick = (result: TocPickResult) => {
    if (tocPickActive) {
      setTocPickResult(result);
    }
  };

  function goToTocEntry<T extends ScoreAnnotation>(entry: ScoreTocEntry, reader: Reader<T>) {
    if (isPicking) {
      return;
    }
    if (entry.targetPageNumber !== reader.currentPage) {
      reader.flush();
    }
    reader.viewport.goToPoint(entry.targetPageNumber, { x: entry.targetX, y: entry.targetY });
  }

  /** Esc desiste de marcar a posição. */
  function handleKey(event: KeyboardEvent): boolean {
    if (!isPicking || event.key !== 'Escape') {
      return false;
    }
    cancelPick();
    return true;
  }

  return {
    tocEntries: sortedTocEntries,
    tocStore,
    tocPanelOpen,
    setTocPanelOpen,
    tocEditorOpen,
    setTocEditorOpen,
    tocPickActive,
    setTocPickActive,
    tocPickResult,
    setTocPickResult,
    /** Para o `onOpenToc` do leitor: sem nada para ver nem editar, não há botão. */
    openToc:
      sortedTocEntries.length > 0 || tocStore ? () => setTocPanelOpen(true) : undefined,

    isPicking,
    cancelPick,
    pick,
    goToTocEntry,
    handleKey,
  };
}

export type ScoreNavigationController = ReturnType<typeof useScoreNavigation>;
