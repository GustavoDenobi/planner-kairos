import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type TouchEvent,
} from "react";
import type * as pdfjs from "pdfjs-dist";
import type { ScoreAnnotation } from "../format";
import {
  buildAnnotatedPdf,
  useAnnotationSession,
  useAnnotationTools,
  type AnnotationEditTool,
  type AnnotationInteractionMode,
  type AnnotationPredicate,
  type AnnotationSaveProgress,
  type AnnotationStore,
  type AnnotationToolPreferencesAdapter,
  type ScoreDraftBase,
} from "../annotations";
import { openPdfDocument, wirePdfDownloadProgress } from "../render";
import { useScoreViewport, type PdfNavigationMode } from "../viewport";
import { groupAnnotationsByPage } from "./group-annotations";
import type { PdfColorMode } from "./pdf-color-mode";
import { useHybridLoadProgress } from "./useHybridLoadProgress";
import { useScreenWakeLock } from "./useScreenWakeLock";

const SWIPE_THRESHOLD_PX = 48;
const PAGE_NAV_BAR_BOTTOM_ZONE_RATIO = 0.5;

function isInteractivePointerTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        "button, select, input, textarea, a, [role='button'], [contenteditable='true']",
      ),
    )
  );
}

export function isNextPageKey(key: string): boolean {
  return key === "ArrowRight" || key === "PageDown" || key === "ArrowDown";
}

export function isPrevPageKey(key: string): boolean {
  return key === "ArrowLeft" || key === "PageUp" || key === "ArrowUp";
}

export type ScoreReaderPreferences = {
  colorMode: PdfColorMode;
  navigation: PdfNavigationMode;
  /** Recorta as margens brancas das páginas. */
  detectContent: boolean;
};

export const DEFAULT_SCORE_READER_PREFERENCES: ScoreReaderPreferences = {
  colorMode: "light",
  navigation: "horizontal",
  detectContent: true,
};

/** Onde o app guarda as preferências; memorize (useMemo) para não recarregar à toa. */
export type ScoreReaderPreferencesAdapter = {
  load: () => ScoreReaderPreferences;
  save: (patch: Partial<ScoreReaderPreferences>) => void;
};

export type UseScoreReaderOptions<T extends ScoreAnnotation, C> = {
  /** De onde abrir o PDF quando não vem pronto em `preloadedPdf`. */
  url: string;
  preloadedPdf?: pdfjs.PDFDocumentProxy | null;
  initialPage?: number;
  /** Anima a chegada (ex.: veio do item anterior de um setlist). */
  entryDirection?: "next" | "prev";

  annotations: T[];
  /** Sem isso o leitor só mostra as anotações. */
  canAnnotate: boolean;
  store: AnnotationStore<T, C>;
  /** Completa o que a ferramenta criou com os campos do app (camada, autor…). */
  completeDraft: (base: ScoreDraftBase) => C;
  createDraft: (input: C) => T;
  toCreateInput: (draft: T) => C;
  /** Espera depois da última alteração antes de salvar; menor quando gravar é barato. */
  autoSaveDelayMs?: number;
  /** Sem permissão de criar onde o usuário está editando agora. */
  readOnly?: boolean;
  /** Pode apagar e editar esta anotação? Memorize. */
  canErase: (annotation: T) => boolean;
  /** Aparece na tela e na exportação? Memorize. */
  isVisible: (annotation: T) => boolean;
  /** Faz parte do que está sendo editado? O resto fica esmaecido. Memorize. */
  isInEditFocus?: (annotation: T) => boolean;

  preferences?: ScoreReaderPreferencesAdapter | null;
  toolPreferences?: AnnotationToolPreferencesAdapter | null;

  /** O app está usando o toque na página para outra coisa (ex.: marcar posição). */
  interactionLocked?: boolean;
  initialFullscreen?: boolean;
  /** Pede ao leitor que vá para uma página (mude o nonce para repetir o pedido). */
  pageRequest?: { page: number; nonce: number } | null;
  onPageChange?: (page: number) => void;
  onFullscreenChange?: (fullscreen: boolean) => void;
  onAnnotatingChange?: (isAnnotating: boolean) => void;
  /** Antes de entrar na anotação (ex.: fechar ferramentas abertas). */
  onBeforeAnnotating?: () => void;
  /**
   * Trecho em que a leitura anda; com `onPastEdge`, a virada lateral para nas
   * bordas dele. As outras páginas continuam acessíveis pela barra de páginas.
   */
  pageRange?: { start: number; end: number | null } | null;
  /** Passou da primeira ou da última página (do trecho, se houver) na navegação lateral. */
  onPastEdge?: (direction: "next" | "prev") => void;
  /** Atalhos de teclado do app; devolva true quando tratar a tecla. */
  onKeyDown?: (event: KeyboardEvent) => boolean;
};

/**
 * Todo o estado do leitor: documento, página e zoom, modos (anotação, laser,
 * tela cheia), sessão de anotação, ferramentas e preferências. `<ScoreReader>`
 * desenha; o app lê daqui o que precisar para os próprios controles.
 */
export function useScoreReader<T extends ScoreAnnotation, C>({
  url,
  preloadedPdf = null,
  initialPage = 1,
  entryDirection,
  annotations,
  canAnnotate,
  store,
  completeDraft,
  createDraft,
  toCreateInput,
  autoSaveDelayMs,
  readOnly = false,
  canErase,
  isVisible,
  isInEditFocus,
  preferences = null,
  toolPreferences = null,
  interactionLocked = false,
  initialFullscreen = false,
  pageRequest = null,
  onPageChange,
  onFullscreenChange,
  onAnnotatingChange,
  onBeforeAnnotating,
  pageRange = null,
  onPastEdge,
  onKeyDown,
}: UseScoreReaderOptions<T, C>) {
  // --- Documento ---

  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedDocumentRef = useRef<{
    pdf: pdfjs.PDFDocumentProxy;
    initialPage: number;
    entryDirection?: "next" | "prev";
  } | null>(null);
  const { progress: loadProgress, reportDownloadProgress } =
    useHybridLoadProgress(loading && !preloadedPdf);
  useScreenWakeLock(!loadFailed);

  // --- Preferências ---

  const [readerPreferences, setReaderPreferences] =
    useState<ScoreReaderPreferences>(
      () => preferences?.load() ?? DEFAULT_SCORE_READER_PREFERENCES,
    );
  const { colorMode, navigation, detectContent } = readerPreferences;
  const inverted = colorMode === "dark";
  useEffect(() => {
    if (preferences) {
      setReaderPreferences(preferences.load());
    }
  }, [preferences]);
  const updatePreferences = useCallback(
    (patch: Partial<ScoreReaderPreferences>) => {
      setReaderPreferences((current) => ({ ...current, ...patch }));
      preferences?.save(patch);
    },
    [preferences],
  );

  // --- Modos ---

  const [isAnnotating, setIsAnnotating] = useState(false);
  const isAnnotatingRef = useRef(isAnnotating);
  isAnnotatingRef.current = isAnnotating;
  const [pointerActive, setPointerActive] = useState(false);
  const pointerActiveRef = useRef(pointerActive);
  pointerActiveRef.current = pointerActive;
  const pageGestureLock = isAnnotating || pointerActive;
  const [editTool, setEditTool] = useState<AnnotationEditTool>("pen");
  const [annotationExitProgress, setAnnotationExitProgress] =
    useState<AnnotationSaveProgress | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(initialFullscreen);
  const [fullscreenControlsVisible, setFullscreenControlsVisible] =
    useState(false);
  const [toolbarPanel, setToolbarPanel] = useState<"zoom" | "more" | null>(
    null,
  );
  const [pageNavBarVisible, setPageNavBarVisible] = useState(false);

  // --- Página e zoom ---

  const flushRef = useRef<() => void>(() => {});
  const singleTapRef = useRef<(point: { x: number; y: number }) => void>(
    () => {},
  );
  const viewport = useScoreViewport<T>({
    pdf,
    numPages,
    navigation,
    detectContent,
    lockPageGestures: pageGestureLock,
    navigationLocked: isAnnotating,
    onBeforePageChange: () => flushRef.current(),
    onPageChange,
    onSingleTap: (point) => singleTapRef.current(point),
    pageRequest,
  });
  const {
    getViewportElement,
    currentPage,
    isGesturing,
    isZoomed,
    annotationsByPageRef,
    visibleCoversByPageRef,
    refit,
    stepPage,
    jumpToPage,
    enterDocument,
  } = viewport;

  // --- Anotações ---

  const session = useAnnotationSession<T, C>({
    annotations,
    canPersist: canAnnotate,
    store,
    createDraft,
    toCreateInput,
    autoSaveDelayMs,
  });
  const { displayAnnotations, flush, undo } = session;
  flushRef.current = flush;
  const addDraft = session.addDraft;
  const tools = useAnnotationTools<T>({
    annotations: displayAnnotations,
    readOnly: !canAnnotate || readOnly,
    inverted,
    isGesturing,
    preferences: toolPreferences,
    addDraft: useCallback(
      (base: ScoreDraftBase) => addDraft(completeDraft(base)),
      [addDraft, completeDraft],
    ),
    applyUpdate: session.applyUpdate,
    recordUpdate: session.recordUpdate,
    erase: session.erase,
  });
  const { reloadPreferences: reloadToolPreferences, clearLaserStrokes } = tools;
  useEffect(() => {
    reloadToolPreferences();
  }, [reloadToolPreferences, toolPreferences]);

  const pageGroupsRef = useRef<Map<number, T[]>>(new Map());
  const annotationsByPage = useMemo(() => {
    const grouped = groupAnnotationsByPage(
      displayAnnotations,
      pageGroupsRef.current,
    );
    pageGroupsRef.current = grouped;
    return grouped;
  }, [displayAnnotations]);
  annotationsByPageRef.current = annotationsByPage;
  const visibleCoversByPage = useMemo(() => {
    const byPage = new Map<number, T[]>();
    for (const [pageNumber, pageAnnotations] of annotationsByPage) {
      const covers = pageAnnotations.filter(
        (annotation) => annotation.type === "cover" && isVisible(annotation),
      );
      if (covers.length > 0) byPage.set(pageNumber, covers);
    }
    return byPage;
  }, [annotationsByPage, isVisible]);
  visibleCoversByPageRef.current = visibleCoversByPage;

  const visibleAnnotations = useMemo(
    () => displayAnnotations.filter(isVisible),
    [displayAnnotations, isVisible],
  );
  const annotatedPdfCacheRef = useRef<{
    pdf: pdfjs.PDFDocumentProxy;
    annotations: T[];
    bytes: Promise<Uint8Array>;
  } | null>(null);
  /** PDF com as anotações visíveis desenhadas (compartilhar, baixar, imprimir). */
  const getAnnotatedPdf = useCallback((): Promise<Uint8Array> | null => {
    if (!pdf) {
      return null;
    }
    const cached = annotatedPdfCacheRef.current;
    if (cached?.pdf === pdf && cached.annotations === visibleAnnotations) {
      return cached.bytes;
    }
    const bytes = (async () => {
      const original = await pdf.getData();
      if (visibleAnnotations.length === 0) {
        return original;
      }
      try {
        return await buildAnnotatedPdf(original, visibleAnnotations);
      } catch (error) {
        console.error(
          "[pdf-export] Não foi possível incluir as anotações no PDF.",
          error,
        );
        return original;
      }
    })();
    annotatedPdfCacheRef.current = {
      pdf,
      annotations: visibleAnnotations,
      bytes,
    };
    return bytes;
  }, [pdf, visibleAnnotations]);

  // --- Carregamento ---

  useEffect(() => {
    let cancelled = false;
    const firstPage = Math.max(1, initialPage);

    const showDocument = (document: pdfjs.PDFDocumentProxy) => {
      setPdf(document);
      setNumPages(document.numPages);
      enterDocument(Math.min(firstPage, document.numPages), entryDirection);
      setLoading(false);
    };

    if (preloadedPdf) {
      const previous = loadedDocumentRef.current;
      if (
        previous?.pdf === preloadedPdf &&
        previous.initialPage === firstPage &&
        previous.entryDirection === entryDirection
      ) {
        return;
      }
      loadedDocumentRef.current = {
        pdf: preloadedPdf,
        initialPage: firstPage,
        entryDirection,
      };
      setLoadFailed(false);
      showDocument(preloadedPdf);
      return;
    }

    loadedDocumentRef.current = null;
    const loadingTask = openPdfDocument({ url });
    wirePdfDownloadProgress(loadingTask, reportDownloadProgress);
    setLoading(true);
    setLoadFailed(false);
    setPdf(null);
    setNumPages(0);
    enterDocument(firstPage, entryDirection);

    loadingTask.promise
      .then((document) => {
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        showDocument(document);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setLoadFailed(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [
    url,
    preloadedPdf,
    initialPage,
    entryDirection,
    reportDownloadProgress,
    enterDocument,
  ]);

  // --- Entrar e sair dos modos ---

  const onBeforeAnnotatingRef = useRef(onBeforeAnnotating);
  onBeforeAnnotatingRef.current = onBeforeAnnotating;
  const { start: startSession, finish: finishSession } = session;

  const enterAnnotationMode = useCallback(() => {
    if (isAnnotatingRef.current) {
      return;
    }
    onBeforeAnnotatingRef.current?.();
    startSession();
    pointerActiveRef.current = false;
    setPointerActive(false);
    clearLaserStrokes();
    setEditTool("pen");
    reloadToolPreferences();
    setIsAnnotating(true);
    setToolbarPanel(null);
    setPageNavBarVisible(false);
  }, [clearLaserStrokes, reloadToolPreferences, startSession]);

  /** Salva e sai; devolve false quando não deu para salvar. */
  const exitAnnotationMode = useCallback(async (): Promise<boolean> => {
    const finished = await finishSession(setAnnotationExitProgress);
    if (!finished) {
      return false;
    }
    isAnnotatingRef.current = false;
    setIsAnnotating(false);
    clearLaserStrokes();
    setToolbarPanel(null);
    return true;
  }, [clearLaserStrokes, finishSession]);

  const togglePointer = useCallback(async () => {
    if (pointerActiveRef.current) {
      pointerActiveRef.current = false;
      setPointerActive(false);
      clearLaserStrokes();
      return;
    }
    if (isAnnotatingRef.current && !(await exitAnnotationMode())) {
      return;
    }
    pointerActiveRef.current = true;
    setPointerActive(true);
  }, [clearLaserStrokes, exitAnnotationMode]);

  const onAnnotatingChangeRef = useRef(onAnnotatingChange);
  onAnnotatingChangeRef.current = onAnnotatingChange;
  useEffect(() => {
    onAnnotatingChangeRef.current?.(isAnnotating);
  }, [isAnnotating]);

  // Entrar ou sair da anotação muda as barras: reajusta o zoom.
  useEffect(() => {
    if (pdf && numPages > 0) {
      refit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnnotating]);

  const setFullscreen = useCallback((fullscreen: boolean) => {
    setIsFullscreen(fullscreen);
    setFullscreenControlsVisible(false);
  }, []);
  const toggleFullscreen = useCallback(
    () => setFullscreen(!isFullscreen),
    [isFullscreen, setFullscreen],
  );

  const onFullscreenChangeRef = useRef(onFullscreenChange);
  onFullscreenChangeRef.current = onFullscreenChange;
  useEffect(() => {
    onFullscreenChangeRef.current?.(isFullscreen);
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen || !pdf) {
      return;
    }
    const frameId = requestAnimationFrame(refit);
    return () => cancelAnimationFrame(frameId);
  }, [isFullscreen, pdf, refit]);

  useEffect(() => {
    if (!isFullscreen) {
      return;
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }
      if (fullscreenControlsVisible) {
        setFullscreenControlsVisible(false);
      } else {
        setFullscreen(false);
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isFullscreen, fullscreenControlsVisible, setFullscreen]);

  const setColorMode = useCallback(
    (mode: PdfColorMode) => updatePreferences({ colorMode: mode }),
    [updatePreferences],
  );
  const toggleDetectContent = useCallback(
    () => updatePreferences({ detectContent: !detectContent }),
    [detectContent, updatePreferences],
  );
  const toggleNavigation = useCallback(() => {
    const next = navigation === "vertical" ? "horizontal" : "vertical";
    updatePreferences({ navigation: next });
    if (next === "horizontal") {
      jumpToPage(1);
    } else {
      setPageNavBarVisible(false);
    }
  }, [jumpToPage, navigation, updatePreferences]);

  // --- Avançar e voltar: botões, teclado e gestos ---

  const onPastEdgeRef = useRef(onPastEdge);
  onPastEdgeRef.current = onPastEdge;
  const rangeStart = pageRange?.start ?? null;
  const rangeEnd = pageRange?.end ?? null;
  const turnPage = useCallback(
    (direction: "next" | "prev") => {
      if (isAnnotating) {
        return;
      }
      const canLeave =
        navigation === "horizontal" &&
        !interactionLocked &&
        Boolean(onPastEdgeRef.current);
      const atEdge =
        direction === "next"
          ? currentPage >= numPages || (canLeave && currentPage === rangeEnd)
          : currentPage <= 1 || (canLeave && currentPage === rangeStart);
      if (!atEdge) {
        stepPage(direction);
        return;
      }
      if (canLeave) {
        flush();
        onPastEdgeRef.current?.(direction);
      }
    },
    [
      currentPage,
      flush,
      interactionLocked,
      isAnnotating,
      navigation,
      numPages,
      rangeEnd,
      rangeStart,
      stepPage,
    ],
  );

  const onKeyDownRef = useRef(onKeyDown);
  onKeyDownRef.current = onKeyDown;
  useEffect(() => {
    if (isAnnotating) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (onKeyDownRef.current?.(event)) {
        event.preventDefault();
      } else if (isNextPageKey(event.key)) {
        event.preventDefault();
        turnPage("next");
      } else if (isPrevPageKey(event.key)) {
        event.preventDefault();
        turnPage("prev");
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAnnotating, turnPage]);

  useEffect(() => {
    if (!isAnnotating) {
      return;
    }
    function handleUndoKey(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.shiftKey ||
        event.key.toLowerCase() !== "z"
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      undo();
    }
    window.addEventListener("keydown", handleUndoKey);
    return () => window.removeEventListener("keydown", handleUndoKey);
  }, [isAnnotating, undo]);

  singleTapRef.current = (point) => {
    if (pageGestureLock || interactionLocked) {
      return;
    }
    const hit = document.elementFromPoint(point.x, point.y);
    const element = getViewportElement();
    if (!element || isInteractivePointerTarget(hit)) {
      return;
    }
    const relativeY = point.y - element.getBoundingClientRect().top;
    const inBottomZone =
      relativeY >= element.clientHeight * (1 - PAGE_NAV_BAR_BOTTOM_ZONE_RATIO);
    if (!isZoomed && inBottomZone) {
      setPageNavBarVisible((current) => !current);
    } else if (isFullscreen) {
      setFullscreenControlsVisible((current) => !current);
    }
  };

  // Deslizar para o lado troca de página. Em tela cheia usa ponteiro (dedo ou
  // mouse); fora dela, só toque.
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const finishSwipe = (x: number, y: number) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (
      !start ||
      navigation !== "horizontal" ||
      pageGestureLock ||
      isZoomed ||
      isGesturing
    ) {
      return;
    }
    const deltaX = x - start.x;
    const deltaY = y - start.y;
    if (
      Math.abs(deltaX) >= SWIPE_THRESHOLD_PX &&
      Math.abs(deltaX) > Math.abs(deltaY)
    ) {
      turnPage(deltaX < 0 ? "next" : "prev");
    }
  };
  const swipeHandlers = isFullscreen
    ? {
        onPointerDown: (event: PointerEvent) => {
          swipeStartRef.current =
            pageGestureLock ||
            isGesturing ||
            isInteractivePointerTarget(event.target)
              ? null
              : { x: event.clientX, y: event.clientY };
        },
        onPointerUp: (event: PointerEvent) =>
          finishSwipe(event.clientX, event.clientY),
        onPointerCancel: () => {
          swipeStartRef.current = null;
        },
      }
    : {
        onTouchStart: (event: TouchEvent) => {
          const touch = event.touches[0];
          swipeStartRef.current =
            !touch ||
            event.touches.length !== 1 ||
            isZoomed ||
            isGesturing ||
            isInteractivePointerTarget(event.target)
              ? null
              : { x: touch.clientX, y: touch.clientY };
        },
        onTouchEnd: (event: TouchEvent) => {
          const touch = event.changedTouches[0];
          if (touch) {
            finishSwipe(touch.clientX, touch.clientY);
          }
        },
      };

  const interactionMode: AnnotationInteractionMode = isAnnotating
    ? editTool
    : pointerActive
      ? "laser"
      : "read";

  return {
    pdf,
    numPages,
    loading,
    loadFailed,
    loadProgress,

    viewport,
    currentPage,
    navigation,
    colorMode,
    inverted,
    detectContent,
    setColorMode,
    toggleNavigation,
    toggleDetectContent,
    turnPage,

    isAnnotating,
    canAnnotate,
    pointerActive,
    interactionMode,
    editTool,
    setEditTool,
    enterAnnotationMode,
    exitAnnotationMode,
    togglePointer,
    annotationExitProgress,

    tools,
    saveStatus: session.saveStatus,
    canUndo: session.canUndo,
    undo,
    flush,
    registerEditorFlush: session.registerEditorFlush,
    annotationsByPage,
    visibleCoversByPage,
    getAnnotatedPdf,
    canErase,
    isVisible: isVisible as AnnotationPredicate<T>,
    isInEditFocus: (isAnnotating && isInEditFocus
      ? isInEditFocus
      : null) as AnnotationPredicate<T> | null,
    /** A borracha e o laser valem mesmo onde não se pode criar. */
    pageReadOnly:
      !canAnnotate ||
      (interactionMode !== "eraser" && interactionMode !== "laser" && readOnly),

    interactionLocked,
    swipeHandlers,
    isFullscreen,
    toggleFullscreen,
    /** A barra de controles está à vista (em tela cheia some até um toque). */
    controlsVisible:
      !isFullscreen || pageGestureLock || fullscreenControlsVisible,
    toolbarPanel,
    setToolbarPanel,
    pageNavBarVisible,
    setPageNavBarVisible,
  };
}

export type ScoreReaderController<T extends ScoreAnnotation = ScoreAnnotation> =
  ReturnType<typeof useScoreReader<T, unknown>>;
