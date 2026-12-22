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
  EMPTY_MEASURE_LAYOUT,
  MeasureAdvanceProgress,
  MeasureMetronomeControls,
  MeasurePageHeader,
  MeasurePageOverlay,
  MeasurePanels,
  useAutoSavedMeasureLayout,
  useMeasureLayout,
  useMeasureReading,
  type MeasureExcerpt,
  type MeasureLayout,
  type SaveMeasureLayout,
} from "@kairos/reader/measures";
import { DEFAULT_AUTO_SAVE_DELAY_MS } from "@kairos/reader/annotations";
import {
  ScoreNavigationOverlay,
  ScoreNavigationPanels,
  useScoreNavigation,
} from "@kairos/reader/navigation";
import {
  continueSetlist,
  handleSetlistKey,
  SetlistFullscreenHeader,
  SetlistNextButton,
  type SetlistNavigation,
} from "@kairos/reader/setlist";
import {
  readerIconButtonClass,
  ScoreReader,
  useScoreReader,
} from "@kairos/reader/ui";
import type { SuggestedTocEntry } from "@/application/ports";
import {
  lockedPagesForFile,
  lockedTocEntryIds,
  type CreatePdfAnnotationInput,
  type CreatePieceFileTocEntryInput,
  type LessonGate,
  type PdfAnnotation,
  type PieceFilePartLink,
  type PieceFileTocEntry,
  type UpdatePdfAnnotationInput,
  type UpdatePieceFileTocEntryInput,
} from "@/domain/repertoire";
import { useLoadingBar } from "@kairos/ui/useLoadingBar";
import { BackButton } from "@kairos/ui/BackButton";
import {
  IconLock,
  IconMusic,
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
  loadHighlightPlaying,
  loadLeadBeats,
  loadPauseBehavior,
  saveHighlightPlaying,
  saveLeadBeats,
  savePauseBehavior,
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
import { useMetronome } from "@kairos/tools/useMetronome";
import {
  RecorderBar,
  type ScoreRecordingContext,
} from "@kairos/tools/RecorderBar";
import type { TransposePartOption } from "@kairos/tools/TunerSettings";
import { TunerBar } from "@kairos/tools/TunerBar";
import { toTocSuggestionResult } from "@/ui/features/repertoire/toc-suggestion";
import {
  useReaderAnnotationLayers,
  type DirectedSetOption,
  type SectionLeadOption,
} from "@/ui/features/repertoire/useReaderAnnotationLayers";
import { useReaderPreferenceAdapters } from "@/ui/features/repertoire/useReaderPreferenceAdapters";
import { useReaderTransposition } from "@/ui/features/repertoire/useReaderTransposition";
import { useStudyRecordingSession } from "@kairos/tools/recording-session-context";
import { ConfirmModal } from "@kairos/ui/ConfirmModal";
import { AnnotationLayersHelp } from "@/ui/features/repertoire/RepertoireHelp";
import { ReaderCloseContext } from "@kairos/ui/reader-close-context";

const EMPTY_LOCKED_PAGES: ReadonlySet<number> = new Set();
const EMPTY_LOCKED_TOC_IDS: ReadonlySet<string> = new Set();

const renderNoteBody = (body: string) => (
  <MarkdownContent markdown={body} compact />
);

export type { DirectedSetOption, SectionLeadOption };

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
  playlist?: SetlistNavigation;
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
  /** Compassos da partitura (processados e ajustados), compartilhados com quem a acessa. */
  measureLayout?: MeasureLayout;
  /** Compassos do trecho da tarefa ou do setlist: ficam marcados, e a partitura abre neles. */
  excerpt?: MeasureExcerpt | null;
  /** Não: só marca o trecho, sem ir até ele. */
  openAtExcerpt?: boolean;
  /** Sem isto, o usuário lê com os compassos mas não os processa nem ajusta. */
  onMeasureLayoutChange?: SaveMeasureLayout;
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
 * volta (camadas, setlist, sumário, liberação de lições e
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
  excerpt = null,
  openAtExcerpt = true,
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
  tocEntries = [],
  canManageToc = false,
  onTocEntryCreate,
  onTocEntryUpdate,
  onTocEntryDelete,
  onTocEntryReorder,
  measureLayout: sharedMeasureLayout = EMPTY_MEASURE_LAYOUT,
  onMeasureLayoutChange,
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
  const scoreNavigation = useScoreNavigation({
    tocEntries,
    tocStore:
      canManageToc && onTocEntryCreate
        ? {
            create: onTocEntryCreate,
            update: async (id, input) => onTocEntryUpdate?.(id, input),
            delete: async (id) => onTocEntryDelete?.(id),
            reorder: async (orderedIds) => onTocEntryReorder?.(orderedIds),
          }
        : null,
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
  const metronome = useMetronome({ userId });
  const [measureError, setMeasureError] = useState<string | null>(null);
  const measureLayout = useMeasureLayout(
    useAutoSavedMeasureLayout({
      initial: sharedMeasureLayout,
      save: onMeasureLayoutChange,
      delayMs: DEFAULT_AUTO_SAVE_DELAY_MS,
      onError: setMeasureError,
    }),
  );
  /** Item do Sumário que o ajuste de compassos pediu para tirar. */
  const [tocRemovalId, setTocRemovalId] = useState<string | null>(null);
  const [leadBeats, setLeadBeats] = useState(() => loadLeadBeats(userId ?? ""));
  const [highlightPlaying, setHighlightPlaying] = useState(() =>
    loadHighlightPlaying(userId ?? ""),
  );
  const [pauseBehavior, setPauseBehavior] = useState(() =>
    loadPauseBehavior(userId ?? ""),
  );
  useEffect(() => {
    setLeadBeats(loadLeadBeats(userId ?? ""));
    setHighlightPlaying(loadHighlightPlaying(userId ?? ""));
    setPauseBehavior(loadPauseBehavior(userId ?? ""));
  }, [userId]);
  const changeLeadBeats = useCallback(
    (beats: number) => {
      setLeadBeats(beats);
      if (userId) {
        saveLeadBeats(userId, beats);
      }
    },
    [userId],
  );
  const changePauseBehavior = useCallback(
    (behavior: typeof pauseBehavior) => {
      setPauseBehavior(behavior);
      if (userId) {
        savePauseBehavior(userId, behavior);
      }
    },
    [userId],
  );
  const changeHighlightPlaying = useCallback(
    (on: boolean) => {
      setHighlightPlaying(on);
      if (userId) {
        saveHighlightPlaying(userId, on);
      }
    },
    [userId],
  );

  const reader = useScoreReader<
    PdfAnnotation,
    Omit<CreatePdfAnnotationInput, "pieceFileId">
  >({
    url,
    preloadedPdf,
    initialPage,
    entryDirection,
    lineModeAvailable: true,
    canEditLines: Boolean(onMeasureLayoutChange),
    systemMap: measureLayout.systemMap,
    systemBoundaries: measureLayout.boundariesByPage,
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
    onPastEdge: (direction) => continueSetlist(playlist, direction),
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

  const measures = useMeasureReading({
    reader,
    layout: measureLayout,
    navigation: scoreNavigation,
    metronome,
    metronomeOpen,
    leadBeats,
    onLeadBeatsChange: changeLeadBeats,
    highlightPlaying,
    onHighlightPlayingChange: changeHighlightPlaying,
    pauseBehavior,
    onPauseBehaviorChange: changePauseBehavior,
    lockedPages,
    excerpt,
    openAtExcerpt,
    onError: setMeasureError,
  });
  // Tirar um item afeta mais do que os compassos: pergunta antes.
  const overlayMeasures = {
    ...measures,
    removeTocEntry: measures.removeTocEntry ? setTocRemovalId : undefined,
  };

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
    await downloadPdfBytes(await bytes, readerInfo?.downloadName);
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

  function handleReaderKey(event: KeyboardEvent): boolean {
    if (scoreNavigation.handleKey(event)) {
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
    if (handleSetlistKey(event, playlist, isAnnotating)) {
      return true;
    }
    return false;
  }

  const header =
    playlist && isFullscreen ? (
      <SetlistFullscreenHeader
        setlist={playlist}
        closeTo={readerCloseTo}
        isAnnotating={isAnnotating}
      />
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
      help={<AnnotationLayersHelp />}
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
      <MeasurePageOverlay
        measures={overlayMeasures}
        reader={reader}
        pageNumber={pageNumber}
      />
      {reader.editingLines ? null : (
        <ScoreNavigationOverlay
          navigation={scoreNavigation}
          reader={reader}
          pageNumber={pageNumber}
        />
      )}
    </>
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
          tools: studyTools,
          layerMenu,
          lineReading: {
            onOpenSettings: () => measures.setSettingsOpen(true),
            saveStatus: measureLayout.saveStatus,
          },
          pageHeader: (pageNumber) => (
            <MeasurePageHeader measures={measures} pageNumber={pageNumber} />
          ),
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
                    metronome={{ ...metronome, togglePlay: measures.togglePlay }}
                    extra={<MeasureMetronomeControls measures={measures} />}
                    bottomEdge={<MeasureAdvanceProgress measures={measures} />}
                  />
                ) : null}
                {tunerOpen ? (
                  <TunerBar
                    settings={transposition}
                    microphoneBlocked={recordingSession.isMicrophoneClaimed}
                  />
                ) : null}
                {inlineAudioBar}
              </>
            ) : null,
          pageOverlay: renderPageOverlay,
          lockedPage: <LockedPagePlaceholder inverted={inverted} />,
          afterPages: <SetlistNextButton setlist={playlist} reader={reader} />,
        }}
      >
        <MeasurePanels
          measures={measures}
          reader={reader}
          whoCanProcess="administradores, regente ou professor do grupo e chefe do naipe"
        />
        {measureError ? (
          <div
            role="alert"
            className="fixed inset-x-0 bottom-20 z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg bg-red-600 px-4 py-2 text-sm text-white shadow-lg"
          >
            {measureError}
            <button
              type="button"
              className="shrink-0 rounded-md bg-white/20 px-2 py-1 text-xs font-medium hover:bg-white/30"
              onClick={() => setMeasureError(null)}
            >
              Fechar
            </button>
          </div>
        ) : null}
        <ConfirmModal
          open={tocRemovalId !== null}
          title="Tirar do Sumário?"
          message={`"${tocEntries.find((entry) => entry.id === tocRemovalId)?.label ?? "Este item"}" sai do Sumário para todos. Lições liberadas, tarefas e programas que apontam para este item também são afetados.`}
          confirmLabel="Tirar do Sumário"
          onClose={() => setTocRemovalId(null)}
          onConfirm={() => {
            if (tocRemovalId) {
              measures.removeTocEntry?.(tocRemovalId);
            }
            setTocRemovalId(null);
          }}
        />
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
