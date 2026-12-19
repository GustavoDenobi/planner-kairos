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
import {
  ScoreNavigationOverlay,
  ScoreNavigationPanels,
  ScoreShortcutsButton,
  useScoreNavigation,
} from "@kairos/reader/navigation";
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
  type PdfAnnotation,
  type PdfNavigationShortcut,
  type PieceFilePartLink,
  type PieceFileTocEntry,
  type UpdatePdfAnnotationInput,
  type UpdatePdfNavigationShortcutInput,
  type UpdatePieceFileTocEntryInput,
} from "@/domain/repertoire";
import { useLoadingBar } from "@kairos/ui/useLoadingBar";
import { BackButton } from "@kairos/ui/BackButton";
import {
  IconChevronRight,
  IconLock,
  IconMusic,
  IconPlaylist,
} from "@kairos/ui/icons";
import { MarkdownContent } from "@kairos/ui/MarkdownContent";
import { AnnotationLayerVisibilityDropdown } from "@kairos/reader/ui";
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
import { ReaderChromeContext } from "@kairos/tools/reader-chrome-context";
import {
  PdfReaderInfoModal,
  type PdfReaderPartInfo,
  type PdfReaderPieceInfo,
} from "@/ui/features/repertoire/PdfReaderInfoModal";
import {
  ReaderToolButtons,
  useReaderToolPanels,
} from "@kairos/tools/ReaderToolButtons";
import { MetronomeBar } from "@kairos/tools/MetronomeBar";
import {
  RecorderBar,
  type ScoreRecordingContext,
} from "@kairos/tools/RecorderBar";
import {
  TranspositionModal,
  type TransposePartOption,
} from "@kairos/tools/TranspositionModal";
import { TunerBar } from "@kairos/tools/TunerBar";
import { ReaderScoreHeading } from "@/ui/features/repertoire/ReaderScoreHeading";
import { toTocSuggestionResult } from "@/ui/features/repertoire/toc-suggestion";
import {
  useReaderAnnotationLayers,
  type DirectedSetOption,
  type SectionLeadOption,
} from "@/ui/features/repertoire/useReaderAnnotationLayers";
import { useReaderPreferenceAdapters } from "@/ui/features/repertoire/useReaderPreferenceAdapters";
import { useReaderTransposition } from "@/ui/features/repertoire/useReaderTransposition";
import { useStudyRecordingSession } from "@kairos/tools/recording-session-context";
import { ReaderCloseContext } from "@kairos/ui/reader-close-context";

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
  transposePartOptions?: TransposePartOption[];
  filePartLinks?: PieceFilePartLink[];
  /** Habilita o gravador no leitor (gravações locais ligadas a este arquivo). */
  recordingContext?: ScoreRecordingContext | null;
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

export type { TransposePartOption };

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
  const readerCloseTo = useContext(ReaderCloseContext);
  const recordingSession = useStudyRecordingSession();
  const closeToolbarPanelRef = useRef<() => void>(() => {});
  const toolPanels = useReaderToolPanels({
    canRecord: Boolean(recordingContext && userId) && !recorderEmbedded,
    onOpen: () => closeToolbarPanelRef.current(),
  });
  const { metronomeOpen, tunerOpen, recorderBarVisible } = toolPanels;
  const [transposeModalOpen, setTransposeModalOpen] = useState(false);
  const [navigationShortcutsVisible, setNavigationShortcutsVisible] = useState(
    () => (userId ? loadNavigationShortcutsVisible(userId) : true),
  );
  useEffect(() => {
    if (userId) {
      setNavigationShortcutsVisible(loadNavigationShortcutsVisible(userId));
    }
  }, [userId]);

  const changeNavigationShortcutsVisible = useCallback(
    (visible: boolean) => {
      setNavigationShortcutsVisible(visible);
      if (userId) {
        saveNavigationShortcutsVisible(userId, visible);
      }
    },
    [userId],
  );
  const scoreNavigation = useScoreNavigation({
    tocEntries,
    shortcuts: navigationShortcuts,
    tocStore:
      canManageToc && onTocEntryCreate
        ? {
            create: onTocEntryCreate,
            update: async (id, input) => onTocEntryUpdate?.(id, input),
            delete: async (id) => onTocEntryDelete?.(id),
            reorder: async (orderedIds) => onTocEntryReorder?.(orderedIds),
          }
        : null,
    shortcutStore:
      canManageNavigationShortcuts && onNavigationShortcutCreate
        ? {
            create: onNavigationShortcutCreate,
            update: async (id, input) => onNavigationShortcutUpdate?.(id, input),
            delete: async (id) => onNavigationShortcutDelete?.(id),
            reorder: async (orderedIds) =>
              onNavigationShortcutReorder?.(orderedIds),
          }
        : null,
    shortcutsVisible: navigationShortcutsVisible,
    onShortcutsVisibleChange: changeNavigationShortcutsVisible,
    initialTocEditorOpen,
  });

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
    interactionLocked: scoreNavigation.isPicking,
    initialFullscreen,
    pageRequest,
    onPageChange,
    onFullscreenChange,
    onAnnotatingChange,
    onBeforeAnnotating: toolPanels.closePracticePanels,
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
    inverted,
    isAnnotating,
    isFullscreen,
    enterAnnotationMode,
    getAnnotatedPdf,
    setToolbarPanel,
  } = reader;
  closeToolbarPanelRef.current = () => setToolbarPanel(null);
  const { currentPageRef } = reader.viewport;
  useLoadingBar("pdf", reader.loading);

  const { ensureEditableLayer, changeEditLayer } = layers;
  useEffect(() => {
    if (isAnnotating) {
      ensureEditableLayer();
    }
  }, [ensureEditableLayer, isAnnotating]);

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
    if (scoreNavigation.handleKey(event, reader)) {
      return true;
    }
    if (scoreNavigation.isPicking) {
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
      <ReaderToolButtons panels={toolPanels} buttonClassName={readerIconButtonClass} />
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
    <ScoreNavigationOverlay
      navigation={scoreNavigation}
      reader={reader}
      pageNumber={pageNumber}
    />
  );

  return (
    <ReaderChromeContext.Provider
      value={{ controlsVisible: reader.controlsVisible }}
    >
      <ScoreReader
        reader={reader}
        lockedPages={lockedPages}
        onOpenToc={scoreNavigation.openToc}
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
            scoreNavigation.shortcutStore ? (
              <ScoreShortcutsButton navigation={scoreNavigation} />
            ) : null,
          controlsFooter: (
            <>
              {recorderBarVisible && recordingContext && userId ? (
                <RecorderBar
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
                  <MetronomeBar
                    userId={userId}
                    onClose={toolPanels.closeMetronome}
                  />
                ) : null}
                {tunerOpen ? (
                  <TunerBar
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
        <ScoreNavigationPanels
          navigation={scoreNavigation}
          reader={reader}
          lockedTocEntryIds={lockedTocIds}
          onSuggestToc={
            onTocSuggest
              ? async () => toTocSuggestionResult(await onTocSuggest())
              : undefined
          }
          tocPickHint="Toque na partitura para marcar a posição da lição"
        />
        <TranspositionModal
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
    </ReaderChromeContext.Provider>
  );
}
