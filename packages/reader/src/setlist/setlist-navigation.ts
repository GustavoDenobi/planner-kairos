import { isNextPageKey, isPrevPageKey } from '../ui';

/** Onde o leitor está dentro de um setlist e como andar por ele. */
export type SetlistNavigation = {
  name: string;
  onOpenItems?: () => void;
  pieceTitle: string;
  partLabel: string | null;
  fileTitle: string;
  segment: string | null;
  observation: string | null;
  currentIndex: number;
  totalItems: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
  /** Botões: abre o item no começo dele. */
  onPreviousItem: () => void;
  onGoNextItem: () => void;
  /** Virada de página: entra no item pela borda de onde veio. */
  onContinueToPreviousItem: () => void;
  onContinueToNextItem: () => void;
  onTitleClick?: () => void;
};

type Direction = 'next' | 'prev';

/** Vai para o item vizinho; anotando, fica onde está. */
export function stepSetlist(
  setlist: SetlistNavigation | null | undefined,
  direction: Direction,
  isAnnotating: boolean,
): void {
  if (isAnnotating) {
    return;
  }
  if (direction === 'next' && setlist?.canGoNext) {
    setlist.onGoNextItem();
  } else if (direction === 'prev' && setlist?.canGoPrevious) {
    setlist.onPreviousItem();
  }
}

/** Para o `onPastEdge` do leitor: a página seguinte é a da próxima obra. */
export function continueSetlist(
  setlist: SetlistNavigation | null | undefined,
  direction: Direction,
): void {
  if (direction === 'next' && setlist?.canGoNext) {
    setlist.onContinueToNextItem();
  } else if (direction === 'prev' && setlist?.canGoPrevious) {
    setlist.onContinueToPreviousItem();
  }
}

/** Shift + avançar ou voltar troca de obra. */
export function handleSetlistKey(
  event: KeyboardEvent,
  setlist: SetlistNavigation | null | undefined,
  isAnnotating: boolean,
): boolean {
  if (!setlist || !event.shiftKey) {
    return false;
  }
  const direction = isNextPageKey(event.key) ? 'next' : isPrevPageKey(event.key) ? 'prev' : null;
  if (!direction) {
    return false;
  }
  stepSetlist(setlist, direction, isAnnotating);
  return true;
}
