import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ScoreAnnotation,
  ScoreShortcut,
  ScoreShortcutInput,
  ScoreTocEntry,
  ScoreTocEntryInput,
} from '../format';
import type { ScoreReaderController } from '../ui';
import type { ShortcutPickRequest, ShortcutPickResult } from './ScoreShortcutEditor';

const TARGET_PULSE_MS = 2100;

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
export type ScoreShortcutStore = ScoreNavigationStore<ScoreShortcut, ScoreShortcutInput>;

type UseScoreNavigationOptions = {
  tocEntries: readonly ScoreTocEntry[];
  shortcuts: readonly ScoreShortcut[];
  /** Sem o armazenamento, o usuário só consulta. */
  tocStore?: ScoreTocStore | null;
  shortcutStore?: ScoreShortcutStore | null;
  shortcutsVisible: boolean;
  onShortcutsVisibleChange: (visible: boolean) => void;
  initialTocEditorOpen?: boolean;
};

const bySortOrder = (a: { sortOrder: number }, b: { sortOrder: number }) =>
  a.sortOrder - b.sortOrder;

/**
 * Sumário e atalhos do leitor. Chame antes de `useScoreReader` e passe a ele
 * `interactionLocked: navigation.isPicking` e `navigation.handleKey`.
 */
export function useScoreNavigation({
  tocEntries,
  shortcuts,
  tocStore = null,
  shortcutStore = null,
  shortcutsVisible,
  onShortcutsVisibleChange,
  initialTocEditorOpen = false,
}: UseScoreNavigationOptions) {
  const [tocPanelOpen, setTocPanelOpen] = useState(false);
  const [tocEditorOpen, setTocEditorOpen] = useState(initialTocEditorOpen);
  const [tocPickActive, setTocPickActive] = useState(false);
  const [tocPickResult, setTocPickResult] = useState<ShortcutPickResult | null>(null);
  const [shortcutEditorOpen, setShortcutEditorOpen] = useState(false);
  const [shortcutPickRequest, setShortcutPickRequest] = useState<ShortcutPickRequest>(null);
  const [shortcutPickResult, setShortcutPickResult] = useState<ShortcutPickResult | null>(null);
  const [pulsingShortcutId, setPulsingShortcutId] = useState<string | null>(null);
  const [pulseToken, setPulseToken] = useState(0);
  const pulseTimeoutRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pulseTimeoutRef.current), []);

  const isPicking = shortcutPickRequest != null || tocPickActive;
  const sortedTocEntries = useMemo(() => [...tocEntries].sort(bySortOrder), [tocEntries]);
  const sortedShortcuts = useMemo(() => [...shortcuts].sort(bySortOrder), [shortcuts]);

  const cancelPick = useCallback(() => {
    setShortcutPickRequest(null);
    setTocPickActive(false);
  }, []);

  const pick = (result: ShortcutPickResult) => {
    if (shortcutPickRequest) {
      setShortcutPickResult(result);
    } else if (tocPickActive) {
      setTocPickResult(result);
    }
  };

  function goToShortcut<T extends ScoreAnnotation>(shortcut: ScoreShortcut, reader: Reader<T>) {
    if (reader.isAnnotating || shortcutPickRequest != null) {
      return;
    }
    setPulsingShortcutId(shortcut.id);
    setPulseToken((token) => token + 1);
    window.clearTimeout(pulseTimeoutRef.current);
    pulseTimeoutRef.current = window.setTimeout(
      () => setPulsingShortcutId(null),
      TARGET_PULSE_MS,
    );
    reader.viewport.goToPoint(
      shortcut.targetPageNumber,
      { x: shortcut.targetX, y: shortcut.targetY },
      'top',
    );
  }

  function goToTocEntry<T extends ScoreAnnotation>(entry: ScoreTocEntry, reader: Reader<T>) {
    if (isPicking) {
      return;
    }
    if (entry.targetPageNumber !== reader.currentPage) {
      reader.flush();
    }
    reader.viewport.goToPoint(entry.targetPageNumber, { x: entry.targetX, y: entry.targetY });
  }

  /** Esc desiste de marcar a posição; de 1 a 9, vai para o atalho. */
  function handleKey<T extends ScoreAnnotation>(event: KeyboardEvent, reader: Reader<T>): boolean {
    if (isPicking) {
      if (event.key === 'Escape') {
        cancelPick();
        return true;
      }
      return false;
    }
    const hasModifier = event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
    const shortcut =
      !hasModifier && /^[1-9]$/.test(event.key)
        ? sortedShortcuts[Number(event.key) - 1]
        : undefined;
    if (!shortcut) {
      return false;
    }
    goToShortcut(shortcut, reader);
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

    shortcuts: sortedShortcuts,
    shortcutStore,
    shortcutsVisible,
    onShortcutsVisibleChange,
    shortcutEditorOpen,
    setShortcutEditorOpen,
    shortcutPickRequest,
    setShortcutPickRequest,
    shortcutPickResult,
    setShortcutPickResult,
    pulsingShortcutId,
    pulseToken,

    isPicking,
    cancelPick,
    pick,
    goToShortcut,
    goToTocEntry,
    handleKey,
  };
}

export type ScoreNavigationController = ReturnType<typeof useScoreNavigation>;
