import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type * as pdfjs from "pdfjs-dist";
import { toNormalizedCoords } from "@kairos/reader/geometry";
import {
  isNextPageKey,
  isPrevPageKey,
  readerIconButtonClass,
  readerMoreOptionClass,
  ScoreReader,
  useScoreReader,
} from "@kairos/reader/ui";
import type { SuggestedTocEntry } from "@/application/ports";
import {
  lockedPagesForFile,
  lockedTocEntryIds,
  type CreatePdfAnnotationInput,
  type CreatePdfNavigationShortcutInput,
  type CreatePieceFileTocEntryInput,
  type LessonGate,
  type NormalizedPoint,
  type PdfAnnotation,
  type PdfNavigationShortcut,
  type PieceFilePartLink,
  type PieceFileTocEntry,
  type UpdatePdfAnnotationInput,
  type UpdatePdfNavigationShortcutInput,
  type UpdatePieceFileTocEntryInput,
} from "@/domain/repertoire";
import { useLoadingBar } from "@/ui/app/loading-bar/useLoadingBar";
import { BackButton } from "@/ui/components/BackButton";
import {
  IconChevronLeft,
  IconChevronRight,
  IconGauge,
  IconLock,
  IconMetronome,
  IconMic,
  IconMusic,
  IconPlaylist,
  IconReturn,
} from "@/ui/components/icons";
import { MarkdownContent } from "@/ui/components/MarkdownContent";
import { AnnotationLayerVisibilityDropdown } from "@/ui/features/repertoire/AnnotationLayerVisibilityDropdown";
import { NavigationShortcutOverlay } from "@/ui/features/repertoire/NavigationShortcutOverlay";
import {
  downloadPdfBytes,
  isShareCancellation,
  sharePdfBytes,
} from "@/ui/features/repertoire/pdf-delivery";
import { printPdfBytes } from "@/ui/features/repertoire/pdf-load";
import {
  loadNavigationShortcutsVisible,
  saveNavigationShortcutsVisible,
} from "@/ui/features/repertoire/pdf-reader-preference-storage";
import { PdfViewerChromeContext } from "@/ui/features/repertoire/pdf-viewer-chrome-context";
import {
  PdfNavigationShortcutEditor,
  type ShortcutPickRequest,
  type ShortcutPickResult,
} from "@/ui/features/repertoire/PdfNavigationShortcutEditor";
import {
  PdfReaderInfoModal,
  type PdfReaderPartInfo,
  type PdfReaderPieceInfo,
} from "@/ui/features/repertoire/PdfReaderInfoModal";
import { PdfViewerMetronomeBar } from "@/ui/features/repertoire/PdfViewerMetronomeBar";
import {
  PdfViewerRecorderBar,
  type PdfViewerRecordingContext,
} from "@/ui/features/repertoire/PdfViewerRecorderBar";
import {
  PdfViewerTranspositionModal,
  type PdfViewerTransposePartOption,
} from "@/ui/features/repertoire/PdfViewerTranspositionModal";
import { PdfViewerTunerBar } from "@/ui/features/repertoire/PdfViewerTunerBar";
import {
  PieceFileTocEditor,
  PieceFileTocPanel,
  type TocPickResult,
} from "@/ui/features/repertoire/PieceFileTocEditor";
import { ReaderScoreHeading } from "@/ui/features/repertoire/ReaderScoreHeading";
import { TocEntryOverlay } from "@/ui/features/repertoire/TocEntryOverlay";
import {
  useReaderAnnotationLayers,
  type DirectedSetOption,
  type SectionLeadOption,
} from "@/ui/features/repertoire/useReaderAnnotationLayers";
import { useReaderPreferenceAdapters } from "@/ui/features/repertoire/useReaderPreferenceAdapters";
import { useReaderTransposition } from "@/ui/features/repertoire/useReaderTransposition";
import { useStudyRecordingSession } from "@/ui/features/study-tools/recording-session/recording-session-context";
import { ReaderCloseContext } from "@/ui/layouts/reader-close-context";

const SHORTCUT_TARGET_PULSE_MS = 2100;
const EMPTY_LOCKED_PAGES: ReadonlySet<number> = new Set();
const EMPTY_LOCKED_TOC_IDS: ReadonlySet<string> = new Set();

const renderNoteBody = (body: string) => (
  <MarkdownContent markdown={body} compact />
);

export type { DirectedSetOption, SectionLeadOption };

export type PdfViewerPlaylistContext = {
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
  onPreviousItem: () => void;
  onGoNextItem: () => void;
  onContinueToPreviousItem: () => void;
  onContinueToNextItem: () => void;
  onTitleClick?: () => void;
};

type PdfViewerPlaylistNavProps = {
  playlist: PdfViewerPlaylistContext;
  onPrevious: () => void;
  onNext: () => void;
  onTitleClick?: () => void;
};

export function PdfViewerPlaylistNav({
  playlist,
  onPrevious,
  onNext,
  onTitleClick,
}: PdfViewerPlaylistNavProps) {
  return (
    <ReaderScoreHeading
      pieceTitle={playlist.pieceTitle}
      partLabel={playlist.partLabel}
      segment={playlist.segment}
      observation={playlist.observation}
      onTitleClick={onTitleClick ?? playlist.onTitleClick}
      playlistNav={{
        canGoPrevious: playlist.canGoPrevious,
        canGoNext: playlist.canGoNext,
        onPrevious,
        onNext,
      }}
    />
  );
}

type PdfViewerProps = {
  url: string;
  userId: string | null;
  annotations: PdfAnnotation[];
  sectionLeadOptions: SectionLeadOption[];
  directedSetOptions?: DirectedSetOption[];
  canEditDirectedLayer?: boolean;
  canLoadThirdPartyDirectedLayers?: boolean;
  includeThirdPartyDirectedLayers?: boolean;
  onIncludeThirdPartyDirectedLayers?: () => void;
  isLoadingThirdPartyDirectedLayers?: boolean;
  directedSetSelectRequest?: { id: string; nonce: number } | null;
  /** Conjuntos dirigidos que devem começar visíveis (ex.: audiência da aula). */
  directedLayerAutoVisibleSetIds?: readonly string[];
  /** Mantém conjuntos da aula antes dos demais no menu de camadas. */
  directedSetOptionsPreserveOrder?: boolean;
  onActiveDirectedSetChange?: (setId: string | null) => void;
  onAnnotatingChange?: (isAnnotating: boolean) => void;
  onManageDirectedSet?: (context?: {
    activeDirectedSetId?: string | null;
  }) => void;
  playlist?: PdfViewerPlaylistContext;
  initialPage?: number;
  /** Abre o editor de sumário assim que o leitor carrega (ex.: vindo da aba Liberações). */
  initialTocEditorOpen?: boolean;
  entryDirection?: "next" | "prev";
  preloadedPdf?: pdfjs.PDFDocumentProxy | null;
  /** Fecha o leitor enquanto o PDF ainda carrega (sem documento pré-carregado). */
  onLoadCancel?: () => void;
  allowDownload?: boolean;
  /** Liberação gradual: páginas e lições ainda não liberadas aparecem bloqueadas. */
  lessonLock?: { gate: LessonGate; pieceFileId: string } | null;
  audioPicker?: {
    visible: boolean;
    onOpenPicker: () => void;
  };
  inlineAudioBar?: ReactNode;
  onAnnotationCreateMany: (
    inputs: Array<Omit<CreatePdfAnnotationInput, "pieceFileId">>,
  ) => Promise<PdfAnnotation[] | null>;
  onAnnotationUpdate: (
    annotationId: string,
    input: UpdatePdfAnnotationInput,
  ) => Promise<PdfAnnotation | null>;
  onAnnotationDelete: (annotationId: string) => Promise<void>;
  navigationShortcuts?: PdfNavigationShortcut[];
  canManageNavigationShortcuts?: boolean;
  onNavigationShortcutCreate?: (
    input: Omit<CreatePdfNavigationShortcutInput, "pieceFileId">,
  ) => Promise<PdfNavigationShortcut | null>;
  onNavigationShortcutUpdate?: (
    id: string,
    input: UpdatePdfNavigationShortcutInput,
  ) => Promise<PdfNavigationShortcut | null>;
  onNavigationShortcutDelete?: (id: string) => Promise<void>;
  onNavigationShortcutReorder?: (orderedIds: string[]) => Promise<void>;
  tocEntries?: PieceFileTocEntry[];
  canManageToc?: boolean;
  onTocEntryCreate?: (
    input: Omit<CreatePieceFileTocEntryInput, "pieceFileId">,
  ) => Promise<PieceFileTocEntry | null>;
  onTocEntryUpdate?: (
    id: string,
    input: UpdatePieceFileTocEntryInput,
  ) => Promise<PieceFileTocEntry | null>;
  onTocEntryDelete?: (id: string) => Promise<void>;
  onTocEntryReorder?: (orderedIds: string[]) => Promise<void>;
  /** Sugestão de lições por IA no editor de sumário. */
  onTocSuggest?: () => Promise<
    { ok: true; value: SuggestedTocEntry[] } | { ok: false; error: string }
  >;
  readerInfo?: {
    open: boolean;
    onClose: () => void;
    piece: PdfReaderPieceInfo;
    part: PdfReaderPartInfo;
    downloadUrl?: string | null;
    downloadName?: string;
  };
  transposePartOptions?: PdfViewerTransposePartOption[];
  filePartLinks?: PieceFilePartLink[];
  /** Habilita o gravador no leitor (gravações locais ligadas a este arquivo). */
  recordingContext?: PdfViewerRecordingContext | null;
  /** Faixa extra dentro da barra de controles (some junto com ela em tela cheia). */
  controlsBarExtra?: ReactNode;
  /** Botões extras na barra de ferramentas, junto de metrônomo/afinador/gravador. */
  toolbarExtraActions?: ReactNode;
  /** Pede ao leitor que vá para uma página (mude o nonce para repetir o pedido). */
  pageRequest?: { page: number; nonce: number } | null;
  /** Avisa a página exibida (para listas que dependem de onde o leitor está). */
  onPageChange?: (page: number) => void;
  /**
   * Os controles de gravação estão em outra faixa (ex.: a da tarefa):
   * esconde a barra e o botão de gravador próprios.
   */
  recorderEmbedded?: boolean;
  /** Abre já em tela cheia (ex.: próximo item de uma playlist). */
  initialFullscreen?: boolean;
  onFullscreenChange?: (fullscreen: boolean) => void;
  /** Título mostrado na barra da tela cheia quando não há playlist. */
  fullscreenHeading?: ReactNode;
};

export type { PdfViewerTransposePartOption };

function LockedPagePlaceholder({ inverted }: { inverted: boolean }) {
  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center shadow-sm ${
        inverted ? "bg-neutral-900 text-neutral-200" : "bg-surface text-text"
      }`}
    >
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <IconLock className="h-7 w-7" />
      </span>
      <p className="text-base font-semibold">Lição ainda não liberada</p>
      <p
        className={`max-w-xs text-sm ${inverted ? "text-neutral-400" : "text-muted"}`}
      >
        Seu professor libera as próximas lições conforme você avança.
      </p>
    </div>
  );
}


/**
 * Leitor do Planner: o `ScoreReader` do pacote com o que é do Planner em
 * volta (camadas, setlist, sumário, atalhos, liberação de lições e
 * ferramentas de estudo).
 */
export function PdfViewer({
  url,
  userId,
  annotations,
  sectionLeadOptions,
  directedSetOptions = [],
  canEditDirectedLayer = false,
  canLoadThirdPartyDirectedLayers = false,
  includeThirdPartyDirectedLayers = false,
  onIncludeThirdPartyDirectedLayers,
  isLoadingThirdPartyDirectedLayers = false,
  directedSetSelectRequest = null,
  directedLayerAutoVisibleSetIds,
  directedSetOptionsPreserveOrder = false,
  onActiveDirectedSetChange,
  onAnnotatingChange,
  onManageDirectedSet,
  playlist,
  initialPage = 1,
  initialTocEditorOpen = false,
  entryDirection,
  preloadedPdf = null,
  onLoadCancel,
  allowDownload = true,
  lessonLock = null,
  audioPicker,
  inlineAudioBar,
  onAnnotationCreateMany,
  onAnnotationUpdate,
  onAnnotationDelete,
  navigationShortcuts = [],
  canManageNavigationShortcuts = false,
  onNavigationShortcutCreate,
  onNavigationShortcutUpdate,
  onNavigationShortcutDelete,
  onNavigationShortcutReorder,
  tocEntries = [],
  canManageToc = false,
  onTocEntryCreate,
  onTocEntryUpdate,
  onTocEntryDelete,
  onTocEntryReorder,
  onTocSuggest,
  readerInfo,
  transposePartOptions = [],
  filePartLinks = [],
  recordingContext = null,
  controlsBarExtra,
  toolbarExtraActions,
  pageRequest = null,
  onPageChange,
  recorderEmbedded = false,
  initialFullscreen = false,
  onFullscreenChange,
  fullscreenHeading,
}: PdfViewerProps) {
  const cancelPick = () => {
    setShortcutPickRequest(null);
    setTocPickActive(false);
  };
  const readerCloseTo = useContext(ReaderCloseContext);
  const [metronomeOpen, setMetronomeOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const recordingSession = useStudyRecordingSession();
  const [transposeModalOpen, setTransposeModalOpen] = useState(false);
  const [shortcutEditorOpen, setShortcutEditorOpen] = useState(false);
  const [shortcutPickRequest, setShortcutPickRequest] =
    useState<ShortcutPickRequest>(null);
  const [shortcutPickResult, setShortcutPickResult] =
    useState<ShortcutPickResult | null>(null);
  const [pulsingShortcutId, setPulsingShortcutId] = useState<string | null>(
    null,
  );
  const [shortcutPulseToken, setShortcutPulseToken] = useState(0);
  const shortcutPulseTimeoutRef = useRef<number | null>(null);
  const [tocPanelOpen, setTocPanelOpen] = useState(false);
  const [tocEditorOpen, setTocEditorOpen] = useState(initialTocEditorOpen);
  const [tocPickActive, setTocPickActive] = useState(false);
  const [tocPickResult, setTocPickResult] = useState<TocPickResult | null>(
    null,
  );
  const isPicking = shortcutPickRequest != null || tocPickActive;
  const [navigationShortcutsVisible, setNavigationShortcutsVisible] = useState(
    () => (userId ? loadNavigationShortcutsVisible(userId) : true),
  );
  useEffect(() => {
    if (userId) {
      setNavigationShortcutsVisible(loadNavigationShortcutsVisible(userId));
    }
  }, [userId]);

  const transposition = useReaderTransposition({
    fileKey: url,
    userId,
    transposePartOptions,
    filePartLinks,
  });
  const layers = useReaderAnnotationLayers({
    fileKey: url,
    userId,
    sectionLeadOptions,
    directedSetOptions,
    canEditDirectedLayer,
    directedSetSelectRequest,
    directedLayerAutoVisibleSetIds,
    onActiveDirectedSetChange,
  });
  const { preferences, toolPreferences } = useReaderPreferenceAdapters(userId);

  const reader = useScoreReader<
    PdfAnnotation,
    Omit<CreatePdfAnnotationInput, "pieceFileId">
  >({
    url,
    preloadedPdf,
    initialPage,
    entryDirection,
    annotations,
    canAnnotate: Boolean(userId),
    store: {
      createMany: onAnnotationCreateMany,
      update: onAnnotationUpdate,
      delete: onAnnotationDelete,
    },
    completeDraft: layers.completeDraft,
    createDraft: layers.createDraft,
    toCreateInput: layers.toCreateInput,
    readOnly: layers.readOnly,
    canErase: layers.canErase,
    isVisible: layers.isVisible,
    isInEditFocus: layers.isInEditFocus,
    preferences,
    toolPreferences,
    interactionLocked: isPicking,
    initialFullscreen,
    pageRequest,
    onPageChange,
    onFullscreenChange,
    onAnnotatingChange,
    onBeforeAnnotating: () => {
      setMetronomeOpen(false);
      setTunerOpen(false);
    },
    onPastEdge: (direction) => {
      if (direction === "next" && playlist?.canGoNext) {
        playlist.onContinueToNextItem();
      } else if (direction === "prev" && playlist?.canGoPrevious) {
        playlist.onContinueToPreviousItem();
      }
    },
    onKeyDown: handleReaderKey,
  });
  const {
    pdf,
    numPages,
    currentPage,
    navigation,
    inverted,
    isAnnotating,
    isFullscreen,
    enterAnnotationMode,
    flush: flushAnnotations,
    getAnnotatedPdf,
    setToolbarPanel,
  } = reader;
  const { goToPoint, currentPageRef } = reader.viewport;
  useLoadingBar("pdf", reader.loading);

  const { ensureEditableLayer, changeEditLayer } = layers;
  useEffect(() => {
    if (isAnnotating) {
      ensureEditableLayer();
    }
  }, [ensureEditableLayer, isAnnotating]);

  const sortedNavigationShortcuts = useMemo(
    () => [...navigationShortcuts].sort((a, b) => a.sortOrder - b.sortOrder),
    [navigationShortcuts],
  );

  const sortedTocEntries = useMemo(
    () => [...tocEntries].sort((a, b) => a.sortOrder - b.sortOrder),
    [tocEntries],
  );

  const lockedPages = useMemo<ReadonlySet<number>>(
    () =>
      lessonLock && numPages > 0
        ? lockedPagesForFile(lessonLock.gate, lessonLock.pieceFileId, numPages)
        : EMPTY_LOCKED_PAGES,
    [lessonLock, numPages],
  );
  const lockedTocIds = useMemo<ReadonlySet<string>>(
    () =>
      lessonLock ? lockedTocEntryIds(lessonLock.gate) : EMPTY_LOCKED_TOC_IDS,
    [lessonLock],
  );

  const toggleMetronome = () => {
    if (!metronomeOpen) {
      setToolbarPanel(null);
      setTunerOpen(false);
    }
    setMetronomeOpen(!metronomeOpen);
  };
  const toggleTuner = () => {
    if (!tunerOpen) {
      setToolbarPanel(null);
      setMetronomeOpen(false);
    }
    setTunerOpen(!tunerOpen);
  };
  const toggleRecorder = () => {
    if (!recorderOpen) {
      setToolbarPanel(null);
    }
    setRecorderOpen(!recorderOpen);
  };

  const canRecord = Boolean(recordingContext && userId) && !recorderEmbedded;
  // Com uma gravação em andamento a barra fica sempre visível, mesmo que tenha começado em outra tela.
  const recorderBarVisible =
    canRecord && (recorderOpen || recordingSession.isMicrophoneClaimed);
  const getCurrentRecordingPage = useCallback(
    () => currentPageRef.current,
    [currentPageRef],
  );
  const { isSessionActive: isRecordingActive, notePage: noteRecordingPage } =
    recordingSession;
  const recordingPieceFileId = recordingContext?.pieceFileId ?? null;

  useEffect(() => {
    if (!isRecordingActive || !recordingPieceFileId || !pdf) {
      return;
    }
    noteRecordingPage(recordingPieceFileId, currentPage);
  }, [
    currentPage,
    isRecordingActive,
    noteRecordingPage,
    pdf,
    recordingPieceFileId,
  ]);

  const handleShare = useCallback(() => {
    const bytes = allowDownload ? getAnnotatedPdf() : null;
    if (!bytes) {
      return;
    }
    void bytes
      .then((data) => sharePdfBytes(data, readerInfo?.downloadName))
      .catch((error) => {
        if (isShareCancellation(error)) {
          return;
        }
      });
  }, [allowDownload, getAnnotatedPdf, readerInfo?.downloadName]);

  const handleDownload = useCallback(async () => {
    const bytes = allowDownload ? getAnnotatedPdf() : null;
    if (!bytes) {
      return;
    }
    downloadPdfBytes(await bytes, readerInfo?.downloadName);
  }, [allowDownload, getAnnotatedPdf, readerInfo?.downloadName]);

  const handlePrint = useCallback(() => {
    const bytes = allowDownload ? getAnnotatedPdf() : null;
    if (!bytes) {
      return;
    }
    void bytes.then(printPdfBytes).catch(() => {});
  }, [allowDownload, getAnnotatedPdf]);

  // Build the annotated file while the info modal is open, so share keeps its user activation.
  const readerInfoOpen = readerInfo?.open ?? false;
  useEffect(() => {
    if (readerInfoOpen && allowDownload) {
      void getAnnotatedPdf()?.catch(() => {});
    }
  }, [readerInfoOpen, allowDownload, getAnnotatedPdf]);

  const handleLayerEdit = useCallback(
    (editValue: string) => {
      changeEditLayer(editValue);
      enterAnnotationMode();
    },
    [changeEditLayer, enterAnnotationMode],
  );
  const { activeEditLayerValue } = layers;
  const handleCreateLayer = useCallback(() => {
    onManageDirectedSet?.({
      activeDirectedSetId: activeEditLayerValue.startsWith("directed:")
        ? activeEditLayerValue.slice("directed:".length)
        : null,
    });
  }, [onManageDirectedSet, activeEditLayerValue]);

  const changeNavigationShortcutsVisible = useCallback(
    (visible: boolean) => {
      setNavigationShortcutsVisible(visible);
      if (userId) {
        saveNavigationShortcutsVisible(userId, visible);
      }
    },
    [userId],
  );

  const startShortcutTargetPulse = useCallback((shortcutId: string) => {
    setPulsingShortcutId(shortcutId);
    setShortcutPulseToken((token) => token + 1);
    if (shortcutPulseTimeoutRef.current != null) {
      window.clearTimeout(shortcutPulseTimeoutRef.current);
    }
    shortcutPulseTimeoutRef.current = window.setTimeout(() => {
      setPulsingShortcutId(null);
      shortcutPulseTimeoutRef.current = null;
    }, SHORTCUT_TARGET_PULSE_MS);
  }, []);

  useEffect(
    () => () => {
      if (shortcutPulseTimeoutRef.current != null) {
        window.clearTimeout(shortcutPulseTimeoutRef.current);
      }
    },
    [],
  );

  const goToShortcut = (shortcut: PdfNavigationShortcut) => {
    if (isAnnotating || shortcutPickRequest != null) {
      return;
    }
    startShortcutTargetPulse(shortcut.id);
    goToPoint(
      shortcut.targetPageNumber,
      { x: shortcut.targetX, y: shortcut.targetY },
      "top",
    );
  };

  const goToTocEntry = (entry: PieceFileTocEntry) => {
    if (isPicking) {
      return;
    }
    if (entry.targetPageNumber !== currentPage) {
      flushAnnotations();
    }
    goToPoint(entry.targetPageNumber, { x: entry.targetX, y: entry.targetY });
  };

  const handleShortcutPageTap = useCallback(
    (pageNumber: number, point: NormalizedPoint) => {
      if (shortcutPickRequest) {
        setShortcutPickResult({
          pageNumber,
          y: point.y,
          x: point.x,
        });
        return;
      }

      if (tocPickActive) {
        setTocPickResult({
          pageNumber,
          y: point.y,
          x: point.x,
        });
      }
    },
    [shortcutPickRequest, tocPickActive],
  );

  const goToPreviousItem = useCallback(() => {
    if (isAnnotating || !playlist?.canGoPrevious) {
      return;
    }
    playlist.onPreviousItem();
  }, [isAnnotating, playlist]);

  const goToNextItem = useCallback(() => {
    if (isAnnotating || !playlist?.canGoNext) {
      return;
    }
    playlist.onGoNextItem();
  }, [isAnnotating, playlist]);

  function handleReaderKey(event: KeyboardEvent): boolean {
    if (isPicking) {
      if (event.key === "Escape") {
        cancelPick();
        return true;
      }
      return false;
    }
    if (
      allowDownload &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "p"
    ) {
      handlePrint();
      return true;
    }
    const hasModifier =
      event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
    if (!hasModifier && /^[1-9]$/.test(event.key)) {
      const shortcut = sortedNavigationShortcuts[Number(event.key) - 1];
      if (shortcut) {
        goToShortcut(shortcut);
        return true;
      }
    }
    if (playlist && event.shiftKey) {
      if (isNextPageKey(event.key)) {
        goToNextItem();
        return true;
      }
      if (isPrevPageKey(event.key)) {
        goToPreviousItem();
        return true;
      }
    }
    return false;
  }

  const header =
    playlist && isFullscreen ? (
      <div className="flex w-full items-center gap-2 border-b border-border bg-surface/95 px-3 py-2">
        {readerCloseTo ? (
          <BackButton fallbackTo={readerCloseTo} variant="close" />
        ) : null}
        {playlist.onOpenItems ? (
          <button
            type="button"
            onClick={playlist.onOpenItems}
            aria-label="Itens do setlist"
            className="inline-flex max-w-[12rem] shrink-0 items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-sm font-medium text-text hover:bg-bg"
          >
            <IconPlaylist className="h-6 w-6 shrink-0" />
            <span className="hidden max-w-[8rem] truncate sm:inline-block">
              {playlist.name}
            </span>
          </button>
        ) : null}
        <span
          className="hidden shrink-0 text-xs font-medium tabular-nums text-muted md:inline"
          aria-label={`Item ${playlist.currentIndex + 1} de ${playlist.totalItems}`}
        >
          {playlist.currentIndex + 1} / {playlist.totalItems}
        </span>
        <div className="min-w-0 flex-1">
          <PdfViewerPlaylistNav
            playlist={playlist}
            onPrevious={goToPreviousItem}
            onNext={goToNextItem}
          />
        </div>
      </div>
    ) : isFullscreen && (fullscreenHeading || readerCloseTo) ? (
      <div className="flex w-full items-center gap-2 border-b border-border bg-surface/95 px-3 py-2">
        {readerCloseTo ? (
          <BackButton fallbackTo={readerCloseTo} variant="close" />
        ) : null}
        <div className="min-w-0 flex-1">{fullscreenHeading}</div>
      </div>
    ) : null;

  const studyTools = (
    <>
      <button
        type="button"
        onClick={toggleMetronome}
        aria-label={
          metronomeOpen ? "Fechar metrônomo" : "Abrir metrônomo"
        }
        aria-pressed={metronomeOpen}
        title={metronomeOpen ? "Fechar metrônomo" : "Metrônomo"}
        className={readerIconButtonClass(metronomeOpen)}
      >
        <IconMetronome className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={toggleTuner}
        aria-label={tunerOpen ? "Fechar afinador" : "Abrir afinador"}
        aria-pressed={tunerOpen}
        title={tunerOpen ? "Fechar afinador" : "Afinador"}
        className={readerIconButtonClass(tunerOpen)}
      >
        <IconGauge className="h-4 w-4" />
      </button>
      {canRecord ? (
        <button
          type="button"
          onClick={toggleRecorder}
          aria-label={
            recorderOpen ? "Fechar gravador" : "Abrir gravador"
          }
          aria-pressed={recorderBarVisible}
          title={recorderOpen ? "Fechar gravador" : "Gravador"}
          className={`${readerIconButtonClass(recorderBarVisible)} relative`}
        >
          <IconMic className="h-4 w-4" />
          {recordingSession.isSessionActive ? (
            <span
              aria-hidden
              className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-600"
            />
          ) : null}
        </button>
      ) : null}
      {toolbarExtraActions}
    </>
  );

  const layerMenu = (
    <AnnotationLayerVisibilityDropdown
      options={layers.layerMenuOptions}
      preserveOptionOrder={directedSetOptionsPreserveOrder}
      onToggle={layers.toggleLayerVisibility}
      showHideAllLayers={directedSetOptions.length > 3}
      onHideAllLayers={layers.hideAllLayers}
      onEditLayer={
        layers.layerMenuOptions.some((option) => option.canEdit)
          ? handleLayerEdit
          : undefined
      }
      onCreateLayer={
        canEditDirectedLayer && onManageDirectedSet
          ? handleCreateLayer
          : undefined
      }
      onShowThirdPartyLayers={onIncludeThirdPartyDirectedLayers}
      showThirdPartyLayersButton={
        canLoadThirdPartyDirectedLayers &&
        !includeThirdPartyDirectedLayers &&
        Boolean(onIncludeThirdPartyDirectedLayers)
      }
      isLoadingThirdPartyLayers={isLoadingThirdPartyDirectedLayers}
      activeEditValue={isAnnotating ? activeEditLayerValue : null}
      isAnnotating={isAnnotating}
      pointerActive={reader.pointerActive}
      onTogglePointer={userId ? () => void reader.togglePointer() : undefined}
      buttonClassName={readerIconButtonClass(false)}
    />
  );

  const renderPageOverlay = (pageNumber: number) => (
    <>
      <NavigationShortcutOverlay
        shortcuts={sortedNavigationShortcuts}
        pageNumber={pageNumber}
        onShortcutPress={goToShortcut}
        inverted={inverted}
        disabled={isPicking}
        visible={navigationShortcutsVisible}
        pulsingShortcutId={pulsingShortcutId}
        pulseToken={shortcutPulseToken}
      />
      {tocEditorOpen || tocPanelOpen ? (
        <TocEntryOverlay
          entries={sortedTocEntries}
          pageNumber={pageNumber}
          onEntryPress={goToTocEntry}
          inverted={inverted}
          disabled={reader.viewport.isGesturing || isPicking}
        />
      ) : null}
      {isPicking ? (
        <button
          type="button"
          className="absolute inset-0 z-30 cursor-crosshair bg-primary/5"
          aria-label="Selecionar posição na partitura"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            handleShortcutPageTap(
              pageNumber,
              toNormalizedCoords(event.clientX, event.clientY, rect),
            );
          }}
        />
      ) : null}
    </>
  );

  return (
    <PdfViewerChromeContext.Provider
      value={{ controlsVisible: reader.controlsVisible }}
    >
      <ScoreReader
        reader={reader}
        lockedPages={lockedPages}
        onOpenToc={
          sortedTocEntries.length > 0 || canManageToc
            ? () => setTocPanelOpen(true)
            : undefined
        }
        renderNoteBody={renderNoteBody}
        onLoadCancel={onLoadCancel}
        loadErrorMessage="Não foi possível carregar a partitura. Verifique a conexão ou baixe o arquivo para uso offline."
        slots={{
          header,
          viewTools: audioPicker?.visible ? (
            <button
              type="button"
              onClick={audioPicker.onOpenPicker}
              aria-label="Áudios da obra"
              title="Áudios da obra"
              className={readerIconButtonClass()}
            >
              <IconMusic className="h-4 w-4" />
            </button>
          ) : null,
          moreOptions: audioPicker?.visible ? (
            <button
              type="button"
              onClick={() => {
                setToolbarPanel(null);
                audioPicker.onOpenPicker();
              }}
              className={readerMoreOptionClass}
            >
              <IconMusic className="h-4 w-4" />
              Áudios da obra
            </button>
          ) : null,
          tools: studyTools,
          layerMenu,
          toolbarEnd:
            canManageNavigationShortcuts && onNavigationShortcutCreate ? (
              <button
                type="button"
                onClick={() => setShortcutEditorOpen(true)}
                aria-label="Atalhos de navegação"
                title="Atalhos"
                className={readerIconButtonClass(shortcutEditorOpen)}
              >
                <IconReturn className="h-4 w-4" />
              </button>
            ) : null,
          controlsFooter: (
            <>
              {recorderBarVisible && recordingContext && userId ? (
                <PdfViewerRecorderBar
                  context={recordingContext}
                  userId={userId}
                  getCurrentPage={getCurrentRecordingPage}
                />
              ) : null}
              {controlsBarExtra}
            </>
          ),
          belowControls:
            metronomeOpen || tunerOpen || inlineAudioBar ? (
              <>
                {metronomeOpen ? (
                  <PdfViewerMetronomeBar
                    userId={userId}
                    onClose={() => setMetronomeOpen(false)}
                  />
                ) : null}
                {tunerOpen ? (
                  <PdfViewerTunerBar
                    transposeSemitones={transposition.semitones}
                    referenceA4Hz={transposition.referenceA4Hz}
                    onReferenceA4Change={transposition.changeReferenceA4}
                    transposeButtonLabel={transposition.buttonLabel}
                    transposeCompactLabel={transposition.compactLabel}
                    transposeButtonHint={transposition.buttonHint}
                    isTransposeActive={transposition.isActive}
                    onOpenTranspose={() => setTransposeModalOpen(true)}
                    microphoneBlocked={recordingSession.isMicrophoneClaimed}
                  />
                ) : null}
                {inlineAudioBar}
              </>
            ) : null,
          pageOverlay: renderPageOverlay,
          lockedPage: <LockedPagePlaceholder inverted={inverted} />,
          afterPages:
            playlist?.canGoNext && !isAnnotating ? (
              <div className="flex w-full shrink-0 justify-center px-4 pb-24 pt-6">
                <button
                  type="button"
                  onClick={goToNextItem}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-base font-semibold text-white shadow-md hover:opacity-90"
                >
                  Próxima obra ({playlist.currentIndex + 2} de{" "}
                  {playlist.totalItems})
                  <IconChevronRight className="h-5 w-5" aria-hidden />
                </button>
              </div>
            ) : null,
        }}
      >
        {isPicking ? (
          <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-4">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-lg border border-primary bg-primary/90 px-4 py-2 text-sm font-medium text-white shadow-md">
              {navigation === "horizontal" && (
                <>
                  <button
                    type="button"
                    onClick={() => reader.turnPage("prev")}
                    disabled={currentPage <= 1}
                    aria-label="Página anterior"
                    className="rounded border border-white/40 p-1 hover:bg-white/10 disabled:opacity-40"
                  >
                    <IconChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums">
                    {currentPage}/{numPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => reader.turnPage("next")}
                    disabled={currentPage >= numPages}
                    aria-label="Próxima página"
                    className="rounded border border-white/40 p-1 hover:bg-white/10 disabled:opacity-40"
                  >
                    <IconChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
              <p>
                {shortcutPickRequest?.kind === "anchor"
                  ? "Toque na partitura para posicionar o botão"
                  : shortcutPickRequest?.kind === "target"
                    ? "Toque na partitura para definir a posição de destino"
                    : "Toque na partitura para marcar a posição da lição"}
              </p>
              <button
                type="button"
                onClick={cancelPick}
                className="rounded border border-white/40 px-2 py-0.5 text-xs hover:bg-white/10"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : null}
        <PieceFileTocPanel
          open={tocPanelOpen}
          entries={sortedTocEntries}
          lockedEntryIds={lockedTocIds}
          canManage={canManageToc && Boolean(onTocEntryCreate)}
          onClose={() => setTocPanelOpen(false)}
          onEntryPress={goToTocEntry}
          onEdit={() => setTocEditorOpen(true)}
        />
        {canManageToc && onTocEntryCreate && (
          <PieceFileTocEditor
            open={tocEditorOpen}
            entries={sortedTocEntries}
            numPages={numPages}
            currentPage={currentPage}
            pickActive={tocPickActive}
            lastPick={tocPickResult}
            onPickConsumed={() => setTocPickResult(null)}
            onClose={() => {
              setTocEditorOpen(false);
              setTocPickActive(false);
              setTocPickResult(null);
            }}
            onRequestPick={setTocPickActive}
            onCreate={async (input) => {
              await onTocEntryCreate(input);
            }}
            onUpdate={async (id, input) => {
              if (onTocEntryUpdate) {
                await onTocEntryUpdate(id, input);
              }
            }}
            onDelete={async (id) => {
              if (onTocEntryDelete) {
                await onTocEntryDelete(id);
              }
            }}
            onReorder={async (orderedIds) => {
              if (onTocEntryReorder) {
                await onTocEntryReorder(orderedIds);
              }
            }}
            onSuggest={onTocSuggest}
            onCreateMany={async (inputs) => {
              const created: PieceFileTocEntry[] = [];
              for (const input of inputs) {
                const entry = await onTocEntryCreate(input);
                if (entry) {
                  created.push(entry);
                }
              }
              // Com entradas já existentes, mantém o sumário na ordem das páginas.
              if (
                created.length > 0 &&
                sortedTocEntries.length > 0 &&
                onTocEntryReorder
              ) {
                const ordered = [...sortedTocEntries, ...created].sort(
                  (left, right) =>
                    left.targetPageNumber - right.targetPageNumber ||
                    (left.targetY ?? 0) - (right.targetY ?? 0),
                );
                await onTocEntryReorder(ordered.map((entry) => entry.id));
              }
              return created.length;
            }}
          />
        )}
        {canManageNavigationShortcuts && onNavigationShortcutCreate && (
          <PdfNavigationShortcutEditor
            open={shortcutEditorOpen}
            shortcuts={sortedNavigationShortcuts}
            numPages={numPages}
            buttonsVisible={navigationShortcutsVisible}
            onButtonsVisibleChange={changeNavigationShortcutsVisible}
            pickRequest={shortcutPickRequest}
            lastPick={shortcutPickResult}
            onPickConsumed={() => setShortcutPickResult(null)}
            onClose={() => {
              setShortcutEditorOpen(false);
              setShortcutPickRequest(null);
              setShortcutPickResult(null);
            }}
            onRequestPick={setShortcutPickRequest}
            onCreate={async (input) => {
              await onNavigationShortcutCreate(input);
            }}
            onUpdate={async (id, input) => {
              if (onNavigationShortcutUpdate) {
                await onNavigationShortcutUpdate(id, input);
              }
            }}
            onDelete={async (id) => {
              if (onNavigationShortcutDelete) {
                await onNavigationShortcutDelete(id);
              }
            }}
            onReorder={async (orderedIds) => {
              if (onNavigationShortcutReorder) {
                await onNavigationShortcutReorder(orderedIds);
              }
            }}
          />
        )}
        <PdfViewerTranspositionModal
          open={transposeModalOpen}
          onClose={() => setTransposeModalOpen(false)}
          partOptions={transposePartOptions}
          semitones={transposition.semitones}
          selectedPartId={transposition.partId}
          onSemitonesChange={transposition.changeSemitones}
          onPartPresetChange={transposition.changePart}
        />
        {readerInfo ? (
          <PdfReaderInfoModal
            open={readerInfo.open}
            onClose={readerInfo.onClose}
            piece={readerInfo.piece}
            part={readerInfo.part}
            allowDownload={allowDownload}
            downloadUrl={readerInfo.downloadUrl}
            downloadName={readerInfo.downloadName}
            onDownload={pdf && allowDownload ? handleDownload : undefined}
            onShare={pdf && allowDownload ? handleShare : undefined}
            onPrint={pdf && allowDownload ? handlePrint : undefined}
          />
        ) : null}
      </ScoreReader>
    </PdfViewerChromeContext.Provider>
  );
}
