import type { SuggestedTocEntry } from "@/application/ports";
import {
  PDF_PAGE_CANVAS_MAX_PIXELS,
  cappedCanvasPixelRatio,
} from "./canvas-pixel-budget";
import {
  Fragment,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import * as pdfjs from "pdfjs-dist";
import {
  downloadPdfBytes,
  isShareCancellation,
  sharePdfBytes,
} from "@/ui/features/repertoire/pdf-delivery";
import {
  openPdfDocument,
  printPdfBytes,
  wirePdfDownloadProgress,
} from "@/ui/features/repertoire/pdf-load";
import {
  buildAnnotatedPdf,
  selectVisibleAnnotations,
} from "@/ui/features/repertoire/pdf-annotation-export";
import { ReaderLoadProgress } from "@/ui/features/repertoire/ReaderLoadProgress";
import { useHybridLoadProgress } from "@/ui/features/repertoire/useHybridLoadProgress";
import { useScreenWakeLock } from "@/ui/features/repertoire/useScreenWakeLock";
import type {
  AnnotationLayer,
  CreatePdfAnnotationInput,
  CreatePdfNavigationShortcutInput,
  HighlightGeometry,
  NormalizedPoint,
  NoteGeometry,
  PdfAnnotation,
  PdfNavigationShortcut,
  PieceFilePartLink,
  PieceFileTocEntry,
  CreatePieceFileTocEntryInput,
  UpdatePieceFileTocEntryInput,
  StrokeGeometry,
  TextFontFamily,
  TextGeometry,
  UpdatePdfAnnotationInput,
  UpdatePdfNavigationShortcutInput,
} from "@/domain/repertoire";
import {
  clampStrokeWidth,
  COVER_ANNOTATION_COLOR,
  COVER_STROKE_WIDTH,
  NOTE_ANNOTATION_COLOR,
  formatPresetColor,
  HIGHLIGHT_STROKE_WIDTH,
  LASER_DEFAULT_PRESET_ID,
  LASER_FADE_MS,
  LASER_FADE_OUT_MS,
  LASER_STROKE_WIDTH,
  PEN_STROKE_WIDTH,
  normalizeTextFontFamily,
  parsePresetColor,
  buildDefaultVisibleLayers,
  resolvePresetAppearance,
  resolvePresetStroke,
} from "@/domain/repertoire";
import {
  lockedPagesForFile,
  lockedTocEntryIds,
  type LessonGate,
} from "@/domain/repertoire";
import { useLoadingBar } from "@/ui/app/loading-bar/useLoadingBar";
import { ReaderScoreHeading } from "@/ui/features/repertoire/ReaderScoreHeading";
import { Modal } from "@/ui/components/Modal";
import {
  IconArrowUpDown,
  IconChevronLeft,
  IconChevronRight,
  IconMaximize,
  IconGauge,
  IconMetronome,
  IconMic,
  IconMoreVertical,
  IconMinimize,
  IconPlaylist,
  IconMusic,
  IconReturn,
  IconAlertTriangle,
  IconCheck,
  IconLoader,
  IconLock,
  IconUndo,
  IconZoomIn,
} from "@/ui/components/icons";
import {
  PdfColorModeDropdown,
  PdfColorModeFilters,
} from "./PdfColorModeDropdown";
import {
  PDF_COLOR_MODE_META,
  pdfPageFilterStyle,
  type PdfColorMode,
} from "./pdf-color-mode";
import {
  ANNOTATION_LAYER_Z_INDEX,
  AnnotationCoverLayer,
  AnnotationHighlightLayer,
  AnnotationInteractionLayer,
  AnnotationLaserLayer,
  AnnotationPenLayer,
  AnnotationTextLayer,
  isAnnotationLayerVisible,
  type AnnotationEditingFocus,
  type AnnotationEditTool,
  type AnnotationInteractionMode,
  type LaserStroke,
  type VisibleLayers,
} from "@/ui/features/repertoire/AnnotationOverlay";
import { AnnotationToolOptions } from "@/ui/features/repertoire/AnnotationToolOptions";
import { CollapsibleNoteLayer } from "@/ui/features/repertoire/CollapsibleNoteLayer";
import {
  NoteAnnotationEditor,
  type NoteAnnotationEditSession,
} from "@/ui/features/repertoire/NoteAnnotationEditor";
import { AnnotationToolPicker } from "@/ui/features/repertoire/AnnotationToolPicker";
import {
  AnnotationLayerVisibilityDropdown,
  type LayerVisibilityOption,
} from "@/ui/features/repertoire/AnnotationLayerVisibilityDropdown";
import {
  simplifyPenStrokeGeometry,
  simplifyStrokeGeometry,
} from "@/ui/features/repertoire/highlight-brush";
import {
  isDraftAnnotationId,
  toNormalizedCoords,
} from "@/ui/features/repertoire/annotation-coordinates";
import type {
  CoverDrawMode,
  HighlightStrokeMode,
} from "@/ui/features/repertoire/highlight-brush";
import { NavigationShortcutOverlay } from "@/ui/features/repertoire/NavigationShortcutOverlay";
import { TocEntryOverlay } from "@/ui/features/repertoire/TocEntryOverlay";
import {
  PdfNavigationShortcutEditor,
  type ShortcutPickRequest,
  type ShortcutPickResult,
} from "@/ui/features/repertoire/PdfNavigationShortcutEditor";
import {
  PieceFileTocEditor,
  PieceFileTocPanel,
  type TocPickResult,
} from "@/ui/features/repertoire/PieceFileTocEditor";
import {
  DEFAULT_ANNOTATION_TOOL_PREFERENCES,
  loadAnnotationToolPreferences,
  loadNavigationShortcutsVisible,
  loadPdfReaderPreferences,
  loadTunerTransposePreferences,
  saveAnnotationToolPreferences,
  saveNavigationShortcutsVisible,
  savePdfReaderPreferences,
  saveTunerTransposePreferences,
  type AnnotationToolPreferences,
  type PdfNavigationMode,
  loadDetectContentPreference,
  saveDetectContentPreference,
} from "@/ui/features/repertoire/pdf-reader-preference-storage";
import {
  isScaleZoomed,
  MAX_PDF_SCALE,
  MIN_PDF_SCALE,
  nextDoubleTapFitMode,
} from "@/ui/features/repertoire/pdf-viewport-gestures";
import {
  getBasePageLayout,
  scalePageLayout,
  type PageLayoutSize,
} from "@/ui/features/repertoire/pdf-page-layout-cache";
import {
  annotationsBoundsRect,
  cropForPage,
  FULL_PAGE_RECT,
  getPageContentRect,
  peekPageContentRect,
  type PageContentRect,
} from "@/ui/features/repertoire/pdf-content-bounds";
import {
  getCachedPageRender,
  storeCachedPageRender,
} from "@/ui/features/repertoire/pdf-page-render-cache";
import { usePdfViewportGestures } from "@/ui/features/repertoire/usePdfViewportGestures";
import { usePdfVisiblePages } from "@/ui/features/repertoire/usePdfVisiblePages";
import { PdfViewerMetronomeBar } from "@/ui/features/repertoire/PdfViewerMetronomeBar";
import {
  PdfViewerTranspositionModal,
  type PdfViewerTransposePartOption,
} from "@/ui/features/repertoire/PdfViewerTranspositionModal";
import { inferDefaultTunerTransposeFromFilePartLinks } from "@/ui/features/repertoire/transpose-part-options";
import {
  PdfViewerRecorderBar,
  type PdfViewerRecordingContext,
} from "@/ui/features/repertoire/PdfViewerRecorderBar";
import { PdfViewerTunerBar } from "@/ui/features/repertoire/PdfViewerTunerBar";
import { PdfViewerChromeContext } from "@/ui/features/repertoire/pdf-viewer-chrome-context";
import { ReaderCloseContext } from "@/ui/layouts/reader-close-context";
import { BackButton } from "@/ui/components/BackButton";
import { useStudyRecordingSession } from "@/ui/features/study-tools/recording-session/recording-session-context";
import {
  clampPartTransposeSemitones,
  formatTransposeKeyWithSemitones,
  transposeKeyPitchClass,
} from "@/domain/ensemble";
import {
  DEFAULT_TUNER_REFERENCE_A4_HZ,
  type TunerReferenceA4Hz,
} from "@/ui/features/repertoire/tuner-reference-a4";
import { PdfViewerPageNavBar } from "@/ui/features/repertoire/PdfViewerPageNavBar";
import {
  PdfReaderInfoModal,
  type PdfReaderPartInfo,
  type PdfReaderPieceInfo,
} from "@/ui/features/repertoire/PdfReaderInfoModal";
import {
  TextAnnotationEditor,
  type TextAnnotationEditSession,
} from "@/ui/features/repertoire/TextAnnotationEditor";

const SWIPE_THRESHOLD_PX = 48;
const SHORTCUT_TARGET_TOP_OFFSET_PX = 50;
const SHORTCUT_TARGET_PULSE_MS = 2100;
const PAGE_NAV_BAR_BOTTOM_ZONE_RATIO = 0.5;

type AnnotationSaveProgress = {
  completed: number;
  total: number;
};

function hasPendingAnnotationChanges(
  drafts: readonly unknown[],
  deletionIds: readonly unknown[],
  updates: object,
): boolean {
  return (
    drafts.length > 0 ||
    deletionIds.length > 0 ||
    Object.keys(updates).length > 0
  );
}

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

function isNextPageKey(key: string): boolean {
  return key === "ArrowRight" || key === "PageDown" || key === "ArrowDown";
}

function isPrevPageKey(key: string): boolean {
  return key === "ArrowLeft" || key === "PageUp" || key === "ArrowUp";
}

function scrollVerticalToPage(container: HTMLElement, pageNumber: number) {
  const pageEl = container.querySelector(
    `[data-page-number="${pageNumber}"]`,
  ) as HTMLElement | null;
  if (!pageEl || pageEl.getBoundingClientRect().height <= 0) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const pageRect = pageEl.getBoundingClientRect();
  container.scrollTop += pageRect.top - containerRect.top;
}

function resolveScrollVisiblePage(container: HTMLElement): number {
  const pages = container.querySelectorAll("[data-page-number]");
  if (pages.length === 0) {
    return 1;
  }

  const containerRect = container.getBoundingClientRect();
  const viewportMid = containerRect.top + containerRect.height / 2;
  let visiblePage = 1;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const pageNode of pages) {
    const pageEl = pageNode as HTMLElement;
    const pageNumber = Number.parseInt(pageEl.dataset.pageNumber ?? "1", 10);
    const pageRect = pageEl.getBoundingClientRect();
    if (pageRect.height <= 0) {
      continue;
    }

    const pageMid = pageRect.top + pageRect.height / 2;
    const distance = Math.abs(pageMid - viewportMid);
    if (distance < bestDistance) {
      bestDistance = distance;
      visiblePage = pageNumber;
    }
  }

  return visiblePage;
}

export type SectionLeadOption = {
  id: string;
  name: string;
  groupName: string;
};

function formatSectionLeadLabel(lead: SectionLeadOption): string {
  return `${lead.groupName} - ${lead.name}`;
}

export type DirectedSetOption = {
  id: string;
  label: string;
  authorLabel?: string;
  canEdit: boolean;
  /** Camada compatível com a audiência da aula (playlist de evento). */
  matchesLessonAudience?: boolean;
};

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

type PdfPageFrameProps = {
  /** Page blends into the viewer: no shadow, background matches the page. */
  continuous?: boolean;
  pdf: pdfjs.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  layoutSize: PageLayoutSize;
  inverted: boolean;
  colorMode: PdfColorMode;
  annotations: PdfAnnotation[];
  interactionMode: AnnotationInteractionMode;
  visibleLayers: VisibleLayers;
  editingFocus: AnnotationEditingFocus | null;
  penColor: string;
  highlightColor: string;
  penStrokeWidth: number;
  highlightStrokeWidth: number;
  highlightStrokeMode: HighlightStrokeMode;
  coverStrokeWidth: number;
  coverDrawMode: CoverDrawMode;
  laserStrokes: LaserStroke[];
  laserColor: string;
  laserStrokeWidth: number;
  readOnly: boolean;
  canEraseAnnotation: (annotation: PdfAnnotation) => boolean;
  onStrokeComplete: (pageNumber: number, geometry: StrokeGeometry) => void;
  onHighlightComplete: (pageNumber: number, geometry: StrokeGeometry) => void;
  onHighlightRectComplete: (
    pageNumber: number,
    geometry: HighlightGeometry,
  ) => void;
  onCoverComplete: (pageNumber: number, geometry: StrokeGeometry) => void;
  onCoverRectComplete: (
    pageNumber: number,
    geometry: HighlightGeometry,
  ) => void;
  onLaserStrokeComplete: (pageNumber: number, geometry: StrokeGeometry) => void;
  onEraseAnnotation: (annotationId: string) => void;
  onTextPlace: (pageNumber: number, point: NormalizedPoint) => void;
  onTextSelect: (annotation: PdfAnnotation) => void;
  onTextMove: (annotationId: string, point: NormalizedPoint) => void;
  onTextDragComplete: (annotationId: string) => void;
  textEditSession: TextAnnotationEditSession | null;
  onTextEditCommit: (session: TextAnnotationEditSession) => void;
  onTextEditCancel: () => void;
  onTextEditDelete?: () => void;
  onTextEditClone: (session: TextAnnotationEditSession) => void;
  onTextEditorStylePreferenceChange: (prefs: {
    textPresetId: string;
    textFontSize: number;
    textFontFamily: TextFontFamily;
  }) => void;
  isAnnotating: boolean;
  expandedNoteIds: ReadonlySet<string>;
  focusedNoteId: string | null;
  noteDisplayOffsets: Record<string, { dx: number; dy: number }>;
  noteEditSession: NoteAnnotationEditSession | null;
  onToggleNoteExpanded: (annotationId: string) => void;
  onFocusNote: (annotationId: string) => void;
  onEditNote: (annotation: PdfAnnotation) => void;
  onNoteMove: (
    annotationId: string,
    point: NormalizedPoint,
    options: { persist: boolean },
  ) => void;
  onNoteDragEnd: (annotationId: string, persist: boolean) => void;
  onNotePlace: (pageNumber: number, point: NormalizedPoint) => void;
  onNoteEditCommit: (session: NoteAnnotationEditSession) => void;
  onNoteEditCancel: () => void;
  onNoteEditDelete?: () => void;
  gesturesActive: boolean;
  navigationShortcuts: PdfNavigationShortcut[];
  onNavigationShortcutPress: (shortcut: PdfNavigationShortcut) => void;
  navigationShortcutsVisible: boolean;
  pulsingShortcutId: string | null;
  shortcutPulseToken: number;
  tocEntries: PieceFileTocEntry[];
  showTocOverlay: boolean;
  onTocEntryPress?: (entry: PieceFileTocEntry) => void;
  shortcutPickRequest: ShortcutPickRequest;
  tocPickActive: boolean;
  onShortcutPageTap: (pageNumber: number, point: NormalizedPoint) => void;
  registerEditorFlush: (flush: () => void) => () => void;
};

function PdfPageFrameComponent({
  continuous = false,
  pdf,
  pageNumber,
  scale,
  layoutSize,
  inverted,
  colorMode,
  annotations,
  interactionMode,
  visibleLayers,
  editingFocus,
  penColor,
  highlightColor,
  penStrokeWidth,
  highlightStrokeWidth,
  highlightStrokeMode,
  coverStrokeWidth,
  coverDrawMode,
  laserStrokes,
  laserColor,
  laserStrokeWidth,
  readOnly,
  canEraseAnnotation,
  onStrokeComplete,
  onHighlightComplete,
  onHighlightRectComplete,
  onCoverComplete,
  onCoverRectComplete,
  onLaserStrokeComplete,
  onEraseAnnotation,
  onTextPlace,
  onTextSelect,
  onTextMove,
  onTextDragComplete,
  textEditSession,
  onTextEditCommit,
  onTextEditCancel,
  onTextEditDelete,
  onTextEditClone,
  onTextEditorStylePreferenceChange,
  isAnnotating,
  expandedNoteIds,
  focusedNoteId,
  noteDisplayOffsets,
  noteEditSession,
  onToggleNoteExpanded,
  onFocusNote,
  onEditNote,
  onNoteMove,
  onNoteDragEnd,
  onNotePlace,
  onNoteEditCommit,
  onNoteEditCancel,
  onNoteEditDelete,
  gesturesActive,
  navigationShortcuts,
  onNavigationShortcutPress,
  navigationShortcutsVisible,
  pulsingShortcutId,
  shortcutPulseToken,
  tocEntries,
  showTocOverlay,
  onTocEntryPress,
  shortcutPickRequest,
  tocPickActive,
  onShortcutPageTap,
  registerEditorFlush,
}: PdfPageFrameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [draftStroke, setDraftStroke] = useState<NormalizedPoint[] | null>(
    null,
  );
  const [draftRect, setDraftRect] = useState<HighlightGeometry | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjs.RenderTask | null = null;
    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        cancelled = true;
      };
    }

    // Render the backing bitmap at device resolution so HiDPI screens stay sharp;
    // the CSS size stays at layoutSize.
    const pixelRatio = cappedCanvasPixelRatio(
      layoutSize.width,
      layoutSize.height,
      Math.min(window.devicePixelRatio || 1, 3),
      PDF_PAGE_CANVAS_MAX_PIXELS,
    );
    const pixelScale = scale * pixelRatio;
    const cached = getCachedPageRender(pdf, pageNumber, pixelScale);
    if (cached) {
      canvas.width = cached.width;
      canvas.height = cached.height;
      const context = canvas.getContext("2d");
      context?.drawImage(cached, 0, 0);
      return () => {
        cancelled = true;
      };
    }

    canvas.width = Math.round(layoutSize.width * pixelRatio);
    canvas.height = Math.round(layoutSize.height * pixelRatio);

    pdf.getPage(pageNumber).then((page) => {
      if (cancelled) {
        return;
      }

      const viewport = page.getViewport({ scale: pixelScale });
      const activeCanvas = canvasRef.current;
      if (!activeCanvas) {
        return;
      }

      activeCanvas.width = viewport.width;
      activeCanvas.height = viewport.height;

      const context = activeCanvas.getContext("2d");
      if (!context) {
        return;
      }

      renderTask = page.render({
        canvasContext: context,
        viewport,
        canvas: activeCanvas,
      });
      return renderTask.promise.then(() => {
        if (!cancelled && canvasRef.current) {
          storeCachedPageRender(pdf, pageNumber, pixelScale, canvasRef.current);
        }
      });
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, scale, layoutSize.height, layoutSize.width]);

  const handleStrokeComplete = useCallback(
    (geometry: StrokeGeometry) => {
      onStrokeComplete(pageNumber, geometry);
    },
    [onStrokeComplete, pageNumber],
  );

  const handleHighlightComplete = useCallback(
    (geometry: StrokeGeometry) => {
      onHighlightComplete(pageNumber, geometry);
    },
    [onHighlightComplete, pageNumber],
  );

  const handleHighlightRectComplete = useCallback(
    (geometry: HighlightGeometry) => {
      onHighlightRectComplete(pageNumber, geometry);
    },
    [onHighlightRectComplete, pageNumber],
  );

  const handleCoverComplete = useCallback(
    (geometry: StrokeGeometry) => {
      onCoverComplete(pageNumber, geometry);
    },
    [onCoverComplete, pageNumber],
  );

  const handleCoverRectComplete = useCallback(
    (geometry: HighlightGeometry) => {
      onCoverRectComplete(pageNumber, geometry);
    },
    [onCoverRectComplete, pageNumber],
  );

  const handleLaserStrokeComplete = useCallback(
    (geometry: StrokeGeometry) => {
      onLaserStrokeComplete(pageNumber, geometry);
    },
    [onLaserStrokeComplete, pageNumber],
  );

  const handleTextPlace = useCallback(
    (point: NormalizedPoint) => {
      onTextPlace(pageNumber, point);
    },
    [onTextPlace, pageNumber],
  );

  const handleNotePlace = useCallback(
    (point: NormalizedPoint) => {
      onNotePlace(pageNumber, point);
    },
    [onNotePlace, pageNumber],
  );

  const pageAspectRatio = layoutSize.width / layoutSize.height;
  const pageTextEditSession =
    textEditSession && textEditSession.pageNumber === pageNumber
      ? textEditSession
      : null;
  const textEditAnnotation =
    pageTextEditSession?.editingId != null
      ? annotations.find(
          (annotation) => annotation.id === pageTextEditSession.editingId,
        )
      : undefined;
  const canDeleteTextEdit =
    textEditAnnotation != null && canEraseAnnotation(textEditAnnotation);

  return (
    <div
      className="relative h-full w-full"
      style={{
        width: layoutSize.width,
        height: layoutSize.height,
      }}
    >
      <div
        className={`relative h-full w-full ${inverted ? "invert" : ""}`}
        style={pdfPageFilterStyle(colorMode)}
      >
        <canvas
          ref={canvasRef}
          className={`block h-full w-full ${inverted ? "bg-black" : "bg-white"} ${
            inverted || continuous ? "" : "shadow-sm"
          }`}
          style={{ width: layoutSize.width, height: layoutSize.height }}
        />
      </div>
      <AnnotationCoverLayer
        pageNumber={pageNumber}
        annotations={annotations}
        visibleLayers={visibleLayers}
        editingFocus={editingFocus}
        inverted={inverted}
        pageAspectRatio={pageAspectRatio}
        coverStrokeWidth={coverStrokeWidth}
        draftStroke={draftStroke}
        draftRect={draftRect}
        showDraft={interactionMode === "cover"}
      />
      <div
        className={`pointer-events-none absolute inset-0 ${inverted ? "invert" : ""}`}
        style={{ zIndex: ANNOTATION_LAYER_Z_INDEX.ink }}
      >
        <AnnotationPenLayer
          pageNumber={pageNumber}
          annotations={annotations}
          visibleLayers={visibleLayers}
          editingFocus={editingFocus}
          inverted={inverted}
          penColor={penColor}
          penStrokeWidth={penStrokeWidth}
          draftStroke={draftStroke}
          showDraft={interactionMode === "pen"}
        />
        <AnnotationTextLayer
          pageNumber={pageNumber}
          annotations={annotations}
          visibleLayers={visibleLayers}
          editingFocus={editingFocus}
          inverted={inverted}
          pageAspectRatio={pageAspectRatio}
        />
      </div>
      <AnnotationHighlightLayer
        pageNumber={pageNumber}
        annotations={annotations}
        visibleLayers={visibleLayers}
        editingFocus={editingFocus}
        inverted={inverted}
        pageAspectRatio={pageAspectRatio}
        highlightColor={highlightColor}
        highlightStrokeWidth={highlightStrokeWidth}
        draftStroke={draftStroke}
        draftRect={draftRect}
        showDraft={interactionMode === "highlight"}
      />
      <div
        className={`pointer-events-none absolute inset-0 ${inverted ? "invert" : ""}`}
        style={{ zIndex: ANNOTATION_LAYER_Z_INDEX.laser }}
      >
        <AnnotationLaserLayer
          pageNumber={pageNumber}
          laserStrokes={laserStrokes}
          laserColor={laserColor}
          laserStrokeWidth={laserStrokeWidth}
          draftStroke={draftStroke}
          showDraft={interactionMode === "laser"}
        />
      </div>
      <AnnotationInteractionLayer
        pageNumber={pageNumber}
        annotations={annotations}
        visibleLayers={visibleLayers}
        editingFocus={editingFocus}
        mode={interactionMode}
        readOnly={readOnly}
        gesturesActive={gesturesActive}
        pageAspectRatio={pageAspectRatio}
        penStrokeWidth={penStrokeWidth}
        highlightStrokeWidth={highlightStrokeWidth}
        highlightStrokeMode={highlightStrokeMode}
        coverStrokeWidth={coverStrokeWidth}
        coverDrawMode={coverDrawMode}
        laserStrokeWidth={laserStrokeWidth}
        canEraseAnnotation={canEraseAnnotation}
        onStrokeComplete={handleStrokeComplete}
        onHighlightComplete={handleHighlightComplete}
        onHighlightRectComplete={handleHighlightRectComplete}
        onCoverComplete={handleCoverComplete}
        onCoverRectComplete={handleCoverRectComplete}
        onLaserStrokeComplete={handleLaserStrokeComplete}
        onEraseAnnotation={onEraseAnnotation}
        onDraftStrokeChange={setDraftStroke}
        onDraftRectChange={setDraftRect}
        onTextPlace={handleTextPlace}
        onTextSelect={onTextSelect}
        onTextMove={onTextMove}
        onTextDragComplete={onTextDragComplete}
        onNotePlace={handleNotePlace}
        textEditing={pageTextEditSession != null}
      />
      {pageTextEditSession ? (
        <TextAnnotationEditor
          session={pageTextEditSession}
          pageWidth={layoutSize.width}
          pageAspectRatio={pageAspectRatio}
          inverted={inverted}
          onCommit={onTextEditCommit}
          onCancel={onTextEditCancel}
          onDelete={canDeleteTextEdit ? onTextEditDelete : undefined}
          symbolsOnly={interactionMode === "symbol"}
          onClone={onTextEditClone}
          onStylePreferenceChange={onTextEditorStylePreferenceChange}
          registerFlush={registerEditorFlush}
        />
      ) : null}
      <CollapsibleNoteLayer
        pageNumber={pageNumber}
        annotations={annotations}
        visibleLayers={visibleLayers}
        editingFocus={editingFocus}
        expandedNoteIds={expandedNoteIds}
        focusedNoteId={focusedNoteId}
        displayOffsets={noteDisplayOffsets}
        isAnnotating={isAnnotating}
        editingNoteId={
          noteEditSession?.pageNumber === pageNumber
            ? (noteEditSession.editingId ?? null)
            : null
        }
        interactionBlocksNotes={
          interactionMode === "eraser" || interactionMode === "laser"
        }
        canEditNote={canEraseAnnotation}
        onToggleExpanded={onToggleNoteExpanded}
        onFocus={onFocusNote}
        onEdit={onEditNote}
        onNoteMove={onNoteMove}
        onNoteDragEnd={onNoteDragEnd}
      />
      {noteEditSession?.pageNumber === pageNumber ? (
        <NoteAnnotationEditor
          session={noteEditSession}
          onCommit={onNoteEditCommit}
          onCancel={onNoteEditCancel}
          registerFlush={registerEditorFlush}
          onDelete={
            noteEditSession.editingId &&
            annotations.some(
              (annotation) =>
                annotation.id === noteEditSession.editingId &&
                canEraseAnnotation(annotation),
            )
              ? onNoteEditDelete
              : undefined
          }
        />
      ) : null}
      <NavigationShortcutOverlay
        shortcuts={navigationShortcuts}
        pageNumber={pageNumber}
        onShortcutPress={onNavigationShortcutPress}
        inverted={inverted}
        disabled={shortcutPickRequest != null || tocPickActive}
        visible={navigationShortcutsVisible}
        pulsingShortcutId={pulsingShortcutId}
        pulseToken={shortcutPulseToken}
      />
      {showTocOverlay && (
        <TocEntryOverlay
          entries={tocEntries}
          pageNumber={pageNumber}
          onEntryPress={onTocEntryPress}
          inverted={inverted}
          disabled={
            gesturesActive || shortcutPickRequest != null || tocPickActive
          }
        />
      )}
      {(shortcutPickRequest != null || tocPickActive) && (
        <button
          type="button"
          className="absolute inset-0 z-30 cursor-crosshair bg-primary/5"
          aria-label="Selecionar posição na partitura"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            onShortcutPageTap(
              pageNumber,
              toNormalizedCoords(event.clientX, event.clientY, rect),
            );
          }}
        />
      )}
    </div>
  );
}

const PdfPageFrame = memo(PdfPageFrameComponent);

type PdfPageSlotProps = Omit<PdfPageFrameProps, "layoutSize"> & {
  shouldRender: boolean;
  locked?: boolean;
  /** Visible part of the page (normalized); null while its detection is pending. */
  contentCrop?: PageContentRect | null;
};

const EMPTY_LOCKED_PAGES: ReadonlySet<number> = new Set();
const EMPTY_LOCKED_TOC_IDS: ReadonlySet<string> = new Set();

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

function PdfPageSlot({
  shouldRender,
  locked = false,
  pdf,
  pageNumber,
  scale,
  inverted,
  contentCrop = FULL_PAGE_RECT,
  ...frameProps
}: PdfPageSlotProps) {
  const [baseLayout, setBaseLayout] = useState<{
    pageNumber: number;
    layout: PageLayoutSize;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    void getBasePageLayout(pdf, pageNumber).then((layout) => {
      if (cancelled) {
        return;
      }
      setBaseLayout({ pageNumber, layout });
    });

    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber]);

  const layoutSize =
    baseLayout && baseLayout.pageNumber === pageNumber
      ? scalePageLayout(baseLayout.layout, scale)
      : null;

  const pageAspect = baseLayout
    ? baseLayout.layout.width / baseLayout.layout.height
    : null;
  const annotationsRect = useMemo(
    () =>
      contentCrop && contentCrop !== FULL_PAGE_RECT && pageAspect
        ? annotationsBoundsRect(frameProps.annotations, pageAspect)
        : null,
    [contentCrop, frameProps.annotations, pageAspect],
  );
  const cropPending = contentCrop === null && !locked;
  const baseCrop = contentCrop ?? FULL_PAGE_RECT;
  const effectiveCrop = annotationsRect
    ? cropForPage(baseCrop, annotationsRect)
    : baseCrop;
  const cropped =
    effectiveCrop !== FULL_PAGE_RECT && !locked && layoutSize != null;
  const slotWidth = layoutSize
    ? layoutSize.width * (cropped ? effectiveCrop.width : 1)
    : undefined;
  const slotHeight = layoutSize
    ? layoutSize.height * (cropped ? effectiveCrop.height : 1)
    : undefined;

  return (
    <div
      className={`relative mx-auto shrink-0 ${cropped ? "overflow-hidden" : ""}`}
      data-page-number={pageNumber}
      style={{
        width: slotWidth,
        height: slotHeight,
        minHeight: slotHeight,
      }}
    >
      <div
        className="absolute"
        style={{
          left: cropped ? -effectiveCrop.x * layoutSize.width : 0,
          top: cropped ? -effectiveCrop.y * layoutSize.height : 0,
          width: layoutSize?.width,
          height: layoutSize?.height,
        }}
      >
        {locked && layoutSize ? (
          <LockedPagePlaceholder inverted={inverted} />
        ) : shouldRender && layoutSize && !cropPending ? (
          <PdfPageFrame
            pdf={pdf}
            pageNumber={pageNumber}
            scale={scale}
            layoutSize={layoutSize}
            inverted={inverted}
            {...frameProps}
          />
        ) : layoutSize ? (
          <div
            className={`h-full w-full ${
              frameProps.continuous
                ? ""
                : `${inverted ? "bg-black/80" : "bg-white/80"} shadow-sm`
            }`}
            aria-hidden
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * Subtle page boundary for the continuous (content-detected) view: a hairline
 * with the page number, so "start of page 2" stays easy to find.
 */
function ContinuousPageDivider({
  pageNumber,
  inverted,
}: {
  pageNumber: number;
  inverted: boolean;
}) {
  const lineClass = inverted ? "bg-neutral-800" : "bg-neutral-200";
  return (
    <div
      className={`flex items-center gap-2 py-1 text-[11px] tabular-nums ${
        inverted ? "text-neutral-500" : "text-neutral-400"
      }`}
      role="separator"
      aria-label={`Página ${pageNumber}`}
    >
      <span className={`h-px flex-1 ${lineClass}`} />
      <span>{pageNumber}</span>
      <span className={`h-px flex-1 ${lineClass}`} />
    </div>
  );
}

let cachedScrollbarWidth: number | null = null;

/** Width of a classic (non-overlay) scrollbar on this device; 0 on overlay scrollbars. */
function measureScrollbarWidth(): number {
  if (cachedScrollbarWidth == null) {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll";
    document.body.appendChild(probe);
    cachedScrollbarWidth = probe.offsetWidth - probe.clientWidth;
    probe.remove();
  }
  return cachedScrollbarWidth;
}

function defaultPreferences(userId: string | null) {
  return userId
    ? loadPdfReaderPreferences(userId)
    : {
        inverted: false,
        colorMode: "light" as PdfColorMode,
        navigation: "horizontal" as PdfNavigationMode,
      };
}

function dedupeSectionLeadOptions(
  options: SectionLeadOption[],
): SectionLeadOption[] {
  const seen = new Set<string>();
  const result: SectionLeadOption[] = [];
  for (const option of options) {
    if (seen.has(option.id)) {
      continue;
    }
    seen.add(option.id);
    result.push(option);
  }
  return result;
}

function createDraftAnnotation(
  input: Omit<CreatePdfAnnotationInput, "pieceFileId">,
  userId: string,
): PdfAnnotation {
  const now = new Date().toISOString();
  return {
    id: `draft-${crypto.randomUUID()}`,
    organizationId: "",
    pieceFileId: "",
    pageNumber: input.pageNumber,
    layer: input.layer,
    type: input.type,
    geometry: input.geometry,
    color: input.color,
    authorUserId: userId,
    sectionId: input.sectionId ?? null,
    annotationSetId: input.annotationSetId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

function draftToCreateInput(
  draft: PdfAnnotation,
): Omit<CreatePdfAnnotationInput, "pieceFileId"> {
  return {
    pageNumber: draft.pageNumber,
    layer: draft.layer,
    type: draft.type,
    geometry: draft.geometry,
    color: draft.color,
    sectionId: draft.sectionId,
    annotationSetId: draft.annotationSetId,
  };
}

const AUTO_SAVE_DEBOUNCE_MS = 5000;
const EMPTY_PAGE_ANNOTATIONS: PdfAnnotation[] = [];

function stabilizePageSlices(
  annotations: PdfAnnotation[],
  previous: Map<number, PdfAnnotation[]>,
): Map<number, PdfAnnotation[]> {
  const grouped = new Map<number, PdfAnnotation[]>();
  for (const annotation of annotations) {
    const bucket = grouped.get(annotation.pageNumber);
    if (bucket) {
      bucket.push(annotation);
    } else {
      grouped.set(annotation.pageNumber, [annotation]);
    }
  }

  const stable = new Map<number, PdfAnnotation[]>();
  for (const [pageNumber, next] of grouped) {
    const prior = previous.get(pageNumber);
    if (
      prior &&
      prior.length === next.length &&
      prior.every((annotation, index) => annotation === next[index])
    ) {
      stable.set(pageNumber, prior);
    } else {
      stable.set(pageNumber, next);
    }
  }

  return stable;
}
const SAVED_INDICATOR_MS = 2000;

type AnnotationSaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

type SessionUndoEntry =
  | { kind: "create"; annotationId: string }
  | { kind: "delete"; annotation: PdfAnnotation; wasDraft: boolean }
  | { kind: "update"; before: PdfAnnotation; after: PdfAnnotation };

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
  const viewportRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const loadedDocumentRef = useRef<{
    pdf: pdfjs.PDFDocumentProxy;
    initialPage: number;
    entryDirection?: "next" | "prev";
  } | null>(null);

  const leadOptions = useMemo(
    () => dedupeSectionLeadOptions(sectionLeadOptions),
    [sectionLeadOptions],
  );
  const canEditSectionLayer = leadOptions.length > 0;

  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const verticalProgrammaticScrollRef = useRef(false);
  const [scale, setScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const fitScaleRef = useRef(fitScale);
  fitScaleRef.current = fitScale;
  const doubleTapFitRef = useRef<() => void>(() => {});
  const viewportSingleTapRef = useRef<
    (point: { x: number; y: number }) => void
  >(() => {});
  const [loading, setLoading] = useState(true);
  const { progress: pdfLoadProgress, reportDownloadProgress } =
    useHybridLoadProgress(loading && !preloadedPdf);
  useLoadingBar("pdf", loading);
  const [error, setError] = useState<string | null>(null);
  useScreenWakeLock(!error);
  const [colorMode, setColorModeState] = useState<PdfColorMode>(
    () => defaultPreferences(userId).colorMode ?? "light",
  );
  const inverted = colorMode === "dark";
  const [navigation, setNavigation] = useState<PdfNavigationMode>(
    () => defaultPreferences(userId).navigation,
  );
  const [navigationShortcutsVisible, setNavigationShortcutsVisible] = useState(
    () => (userId ? loadNavigationShortcutsVisible(userId) : true),
  );
  const [detectContent, setDetectContent] = useState(() =>
    userId ? loadDetectContentPreference(userId) : true,
  );
  /** Bumped whenever a page's content detection settles, to re-read the crops. */
  const [contentRectsVersion, setContentRectsVersion] = useState(0);
  const [shouldAnimate, setShouldAnimate] = useState(false);
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [horizontalSlideKey, setHorizontalSlideKey] = useState(0);
  const [isAnnotating, setIsAnnotating] = useState(false);
  const [pointerActive, setPointerActive] = useState(false);
  const [saveStatus, setSaveStatus] = useState<AnnotationSaveStatus>("idle");
  const [draftAnnotations, setDraftAnnotations] = useState<PdfAnnotation[]>([]);
  const [pendingDeletionIds, setPendingDeletionIds] = useState<string[]>([]);
  const [pendingUpdates, setPendingUpdates] = useState<
    Record<string, UpdatePdfAnnotationInput>
  >({});
  const [textEditSession, setTextEditSession] =
    useState<TextAnnotationEditSession | null>(null);
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [noteEditSession, setNoteEditSession] =
    useState<NoteAnnotationEditSession | null>(null);
  const [noteDisplayOffsets, setNoteDisplayOffsets] = useState<
    Record<string, { dx: number; dy: number }>
  >({});
  const noteDragBeforeRef = useRef<PdfAnnotation | null>(null);
  const [sessionUndoStack, setSessionUndoStack] = useState<SessionUndoEntry[]>(
    [],
  );
  const autoSaveTimeoutRef = useRef<number | null>(null);
  const savedIndicatorTimeoutRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const inFlightSaveDraftIdsRef = useRef<Set<string>>(new Set());
  const undoneDuringSaveDraftIdsRef = useRef<Set<string>>(new Set());
  const hasAnnotatedRef = useRef(false);
  const isAnnotatingRef = useRef(isAnnotating);
  isAnnotatingRef.current = isAnnotating;
  const pointerActiveRef = useRef(pointerActive);
  pointerActiveRef.current = pointerActive;
  const pageGestureLock = isAnnotating || pointerActive;
  const draftAnnotationsRef = useRef(draftAnnotations);
  draftAnnotationsRef.current = draftAnnotations;
  const pendingDeletionIdsRef = useRef(pendingDeletionIds);
  pendingDeletionIdsRef.current = pendingDeletionIds;
  const pendingUpdatesRef = useRef(pendingUpdates);
  pendingUpdatesRef.current = pendingUpdates;
  const persistDraftChangesRef = useRef<
    (
      onProgress?: (progress: AnnotationSaveProgress) => void,
    ) => Promise<boolean>
  >(async () => true);
  const saveDoneRef = useRef<Promise<boolean> | null>(null);
  const exitingAnnotationRef = useRef(false);
  const [annotationExitProgress, setAnnotationExitProgress] =
    useState<AnnotationSaveProgress | null>(null);
  const editorFlushersRef = useRef(new Set<() => void>());
  const flushPendingAnnotationChangesRef = useRef<() => void>(() => {});
  const registerEditorFlush = useCallback((flush: () => void) => {
    editorFlushersRef.current.add(flush);
    return () => {
      editorFlushersRef.current.delete(flush);
    };
  }, []);
  const [laserStrokes, setLaserStrokes] = useState<LaserStroke[]>([]);
  const laserTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(
    new Set(),
  );
  const [interactionMode, setInteractionMode] =
    useState<AnnotationEditTool>("pen");
  const [annotationToolPrefs, setAnnotationToolPrefs] =
    useState<AnnotationToolPreferences>(() =>
      userId
        ? loadAnnotationToolPreferences(userId)
        : DEFAULT_ANNOTATION_TOOL_PREFERENCES,
    );
  const [activeLayer, setActiveLayer] = useState<AnnotationLayer>("personal");
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    leadOptions[0]?.id ?? null,
  );
  const canShowDirectedLayer =
    canEditDirectedLayer || directedSetOptions.length > 0;
  const editableDirectedSets = useMemo(
    () => directedSetOptions.filter((option) => option.canEdit),
    [directedSetOptions],
  );

  const [activeDirectedSetId, setActiveDirectedSetId] = useState<string | null>(
    editableDirectedSets[0]?.id ?? directedSetOptions[0]?.id ?? null,
  );
  const directedSetOptionsRef = useRef(directedSetOptions);
  directedSetOptionsRef.current = directedSetOptions;
  const autoVisibleSetIdsRef = useRef(directedLayerAutoVisibleSetIds);
  autoVisibleSetIdsRef.current = directedLayerAutoVisibleSetIds;
  const manualDirectedVisibilityRef = useRef(new Set<string>());
  const [visibleLayers, setVisibleLayers] = useState<VisibleLayers>(() =>
    buildDefaultVisibleLayers(
      directedSetOptions.map((option) => option.id),
      directedLayerAutoVisibleSetIds ?? [],
    ),
  );
  const [isFullscreen, setIsFullscreen] = useState(initialFullscreen);
  const readerCloseTo = useContext(ReaderCloseContext);
  const controlsBarRef = useRef<HTMLDivElement>(null);
  const [controlsBarHeight, setControlsBarHeight] = useState(0);
  useEffect(() => {
    const element = controlsBarRef.current;
    if (!isFullscreen || !element) {
      return;
    }
    const update = () => setControlsBarHeight(element.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isFullscreen]);
  const onFullscreenChangeRef = useRef(onFullscreenChange);
  onFullscreenChangeRef.current = onFullscreenChange;
  useEffect(() => {
    onFullscreenChangeRef.current?.(isFullscreen);
  }, [isFullscreen]);
  const [fullscreenControlsVisible, setFullscreenControlsVisible] =
    useState(false);
  const [mobileToolbarPanel, setMobileToolbarPanel] = useState<
    "zoom" | "more" | null
  >(null);
  const [metronomeOpen, setMetronomeOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const recordingSession = useStudyRecordingSession();
  const [transposeModalOpen, setTransposeModalOpen] = useState(false);
  const [tunerTransposeSemitones, setTunerTransposeSemitones] = useState(0);
  const [tunerTransposePartId, setTunerTransposePartId] = useState<
    string | null
  >(null);
  const [tunerReferenceA4Hz, setTunerReferenceA4Hz] =
    useState<TunerReferenceA4Hz>(DEFAULT_TUNER_REFERENCE_A4_HZ);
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
  const [pageNavBarVisible, setPageNavBarVisible] = useState(false);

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

  useEffect(() => {
    if (!userId) {
      setAnnotationToolPrefs(DEFAULT_ANNOTATION_TOOL_PREFERENCES);
      return;
    }
    setAnnotationToolPrefs(loadAnnotationToolPreferences(userId));
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setTunerTransposeSemitones(0);
      setTunerTransposePartId(null);
      setTunerReferenceA4Hz(DEFAULT_TUNER_REFERENCE_A4_HZ);
      return;
    }
    const preferences = loadTunerTransposePreferences(userId);
    setTunerTransposeSemitones(preferences.tunerTransposeSemitones);
    setTunerTransposePartId(preferences.tunerTransposePartId);
    setTunerReferenceA4Hz(preferences.tunerReferenceA4Hz);
  }, [userId]);

  useEffect(() => {
    if (!userId || !tunerTransposePartId || transposePartOptions.length === 0) {
      return;
    }
    if (
      transposePartOptions.some((option) => option.id === tunerTransposePartId)
    ) {
      return;
    }
    setTunerTransposePartId(null);
    saveTunerTransposePreferences(userId, { tunerTransposePartId: null });
  }, [transposePartOptions, tunerTransposePartId, userId]);

  useEffect(() => {
    const inferred = inferDefaultTunerTransposeFromFilePartLinks(
      filePartLinks,
      transposePartOptions,
    );
    if (inferred) {
      const semitones = clampPartTransposeSemitones(inferred.semitones);
      setTunerTransposePartId(inferred.partId);
      setTunerTransposeSemitones(semitones);
      return;
    }
    setTunerTransposePartId(null);
    setTunerTransposeSemitones(0);
  }, [filePartLinks, transposePartOptions, url]);

  useEffect(() => {
    manualDirectedVisibilityRef.current = new Set();
    setVisibleLayers(
      buildDefaultVisibleLayers(
        directedSetOptionsRef.current.map((option) => option.id),
        autoVisibleSetIdsRef.current ?? [],
      ),
    );
  }, [url]);

  useEffect(() => {
    const autoVisible = new Set(directedLayerAutoVisibleSetIds ?? []);
    setVisibleLayers((current) => {
      const directed = { ...current.directed };
      let changed = false;
      for (const option of directedSetOptions) {
        if (manualDirectedVisibilityRef.current.has(option.id)) {
          if (directed[option.id] === undefined) {
            directed[option.id] = autoVisible.has(option.id);
            changed = true;
          }
          continue;
        }
        const nextVisible = autoVisible.has(option.id);
        if (directed[option.id] !== nextVisible) {
          directed[option.id] = nextVisible;
          changed = true;
        }
      }
      return changed ? { ...current, directed } : current;
    });
  }, [directedLayerAutoVisibleSetIds, directedSetOptions]);

  useEffect(() => {
    if (leadOptions.length === 0) {
      setActiveSectionId(null);
      setActiveLayer("personal");
      return;
    }
    setActiveSectionId((current) => {
      if (current && leadOptions.some((option) => option.id === current)) {
        return current;
      }
      return leadOptions[0]?.id ?? null;
    });
  }, [leadOptions]);

  useEffect(() => {
    if (directedSetOptions.length === 0) {
      setActiveDirectedSetId(null);
      return;
    }

    setActiveDirectedSetId((current) => {
      if (
        current &&
        directedSetOptions.some((option) => option.id === current)
      ) {
        return current;
      }
      return editableDirectedSets[0]?.id ?? directedSetOptions[0]?.id ?? null;
    });
  }, [directedSetOptions, editableDirectedSets]);

  useEffect(() => {
    if (!directedSetSelectRequest) {
      return;
    }
    const { id } = directedSetSelectRequest;
    if (!directedSetOptions.some((option) => option.id === id)) {
      return;
    }
    setActiveDirectedSetId(id);
    setActiveLayer("directed");
  }, [directedSetSelectRequest, directedSetOptions]);

  useEffect(() => {
    onActiveDirectedSetChange?.(
      activeLayer === "directed" ? activeDirectedSetId : null,
    );
  }, [activeDirectedSetId, activeLayer, onActiveDirectedSetChange]);

  useEffect(() => {
    onAnnotatingChange?.(isAnnotating);
  }, [isAnnotating, onAnnotatingChange]);

  const layerMenuOptions = useMemo((): LayerVisibilityOption[] => {
    const options: LayerVisibilityOption[] = [];

    if (userId) {
      options.push({
        id: "personal",
        label: "Pessoal",
        visible: visibleLayers.personal,
        canEdit: true,
        editValue: "personal",
      });
    }

    if (canEditSectionLayer) {
      for (const lead of leadOptions) {
        options.push({
          id: "section",
          label: formatSectionLeadLabel(lead),
          visible: visibleLayers.section,
          canEdit: true,
          editValue: `section:${lead.id}`,
        });
      }
    }

    if (canShowDirectedLayer) {
      for (const option of directedSetOptions) {
        options.push({
          id: option.id,
          label: option.label,
          authorLabel: option.authorLabel,
          badge: option.matchesLessonAudience ? "Aula" : undefined,
          visible: visibleLayers.directed[option.id] ?? false,
          canEdit: option.canEdit,
          editValue: option.canEdit ? `directed:${option.id}` : undefined,
        });
      }
    }

    return options;
  }, [
    userId,
    canEditSectionLayer,
    canShowDirectedLayer,
    leadOptions,
    directedSetOptions,
    visibleLayers,
  ]);

  const toggleLayerVisibility = useCallback((id: string) => {
    if (id === "personal") {
      setVisibleLayers((current) => ({
        ...current,
        personal: !current.personal,
      }));
      return;
    }

    if (id === "section") {
      setVisibleLayers((current) => ({
        ...current,
        section: !current.section,
      }));
      return;
    }

    setVisibleLayers((current) => {
      manualDirectedVisibilityRef.current.add(id);
      return {
        ...current,
        directed: {
          ...current.directed,
          [id]: !(current.directed[id] ?? false),
        },
      };
    });
  }, []);

  const hideAllLayers = useCallback(() => {
    for (const option of directedSetOptions) {
      manualDirectedVisibilityRef.current.add(option.id);
    }
    setVisibleLayers((current) => {
      const directed = { ...current.directed };
      for (const id of Object.keys(directed)) {
        directed[id] = false;
      }
      for (const option of directedSetOptions) {
        directed[option.id] = false;
      }
      return { personal: false, section: false, directed };
    });
  }, [directedSetOptions]);

  const editLayerOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [
      { value: "personal", label: "Pessoal" },
    ];

    if (canEditSectionLayer) {
      for (const lead of leadOptions) {
        options.push({
          value: `section:${lead.id}`,
          label: formatSectionLeadLabel(lead),
        });
      }
    }

    if (canEditDirectedLayer) {
      for (const set of editableDirectedSets) {
        options.push({
          value: `directed:${set.id}`,
          label: set.label,
        });
      }
    }

    return options;
  }, [
    canEditSectionLayer,
    canEditDirectedLayer,
    leadOptions,
    editableDirectedSets,
  ]);

  const activeEditLayerValue = useMemo(() => {
    if (activeLayer === "section" && activeSectionId) {
      return `section:${activeSectionId}`;
    }
    if (activeLayer === "directed" && activeDirectedSetId) {
      return `directed:${activeDirectedSetId}`;
    }
    if (editLayerOptions.some((option) => option.value === "personal")) {
      return "personal";
    }
    return editLayerOptions[0]?.value ?? "personal";
  }, [activeLayer, activeSectionId, activeDirectedSetId, editLayerOptions]);

  const handleEditLayerChange = useCallback((value: string) => {
    if (value === "personal") {
      setActiveLayer("personal");
      return;
    }

    if (value.startsWith("section:")) {
      setActiveLayer("section");
      setActiveSectionId(value.slice("section:".length));
      return;
    }

    if (value.startsWith("directed:")) {
      setActiveLayer("directed");
      setActiveDirectedSetId(value.slice("directed:".length));
    }
  }, []);

  useEffect(() => {
    if (!isAnnotating) {
      return;
    }

    if (
      editLayerOptions.some((option) => option.value === activeEditLayerValue)
    ) {
      return;
    }

    const fallback = editLayerOptions[0]?.value;
    if (fallback) {
      handleEditLayerChange(fallback);
    }
  }, [
    isAnnotating,
    editLayerOptions,
    activeEditLayerValue,
    handleEditLayerChange,
  ]);

  const persistPreferences = useCallback(
    (
      patch: Partial<{
        inverted: boolean;
        colorMode: PdfColorMode;
        navigation: PdfNavigationMode;
      }>,
    ) => {
      if (!userId) {
        return;
      }
      const current = loadPdfReaderPreferences(userId);
      savePdfReaderPreferences(userId, { ...current, ...patch });
    },
    [userId],
  );

  useEffect(() => {
    if (!userId) {
      return;
    }
    const preferences = loadPdfReaderPreferences(userId);
    setColorModeState(preferences.colorMode ?? "light");
    setNavigation(preferences.navigation);
    setNavigationShortcutsVisible(
      preferences.navigationShortcutsVisible !== false,
    );
    setDetectContent(preferences.detectContent !== false);
  }, [userId]);

  const toggleDetectContent = useCallback(() => {
    setDetectContent((current) => {
      const next = !current;
      if (userId) {
        saveDetectContentPreference(userId, next);
      }
      return next;
    });
  }, [userId]);

  const setNavigationShortcutsVisiblePreference = useCallback(
    (visible: boolean) => {
      setNavigationShortcutsVisible(visible);
      if (userId) {
        saveNavigationShortcutsVisible(userId, visible);
      }
    },
    [userId],
  );

  const changeColorMode = useCallback(
    (mode: PdfColorMode) => {
      setColorModeState(mode);
      persistPreferences({ colorMode: mode, inverted: mode === "dark" });
    },
    [persistPreferences],
  );

  const toggleNavigation = useCallback(() => {
    setNavigation((current) => {
      const next: PdfNavigationMode =
        current === "vertical" ? "horizontal" : "vertical";
      persistPreferences({ navigation: next });
      if (next === "horizontal") {
        setCurrentPage(1);
        setShouldAnimate(false);
      } else {
        setPageNavBarVisible(false);
      }
      return next;
    });
  }, [persistPreferences]);

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    setFullscreenControlsVisible(false);
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    setFullscreenControlsVisible(false);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  const toggleMetronome = useCallback(() => {
    setMetronomeOpen((current) => {
      const next = !current;
      if (next) {
        setMobileToolbarPanel(null);
        setTunerOpen(false);
      }
      return next;
    });
  }, []);

  const closeMetronome = useCallback(() => {
    setMetronomeOpen(false);
  }, []);

  const handleTransposeSemitonesChange = useCallback(
    (nextSemitones: number) => {
      const clamped = clampPartTransposeSemitones(nextSemitones);
      setTunerTransposeSemitones(clamped);
      if (userId) {
        saveTunerTransposePreferences(userId, {
          tunerTransposeSemitones: clamped,
        });
      }
    },
    [userId],
  );

  const handleTransposePartPresetChange = useCallback(
    (partId: string | null) => {
      setTunerTransposePartId(partId);
      if (partId === null) {
        setTunerTransposeSemitones(0);
        if (userId) {
          saveTunerTransposePreferences(userId, {
            tunerTransposePartId: null,
            tunerTransposeSemitones: 0,
          });
        }
        return;
      }

      const part = transposePartOptions.find((option) => option.id === partId);
      const semitones = clampPartTransposeSemitones(
        part?.defaultTransposeSemitones ?? 0,
      );
      setTunerTransposeSemitones(semitones);
      if (userId) {
        saveTunerTransposePreferences(userId, {
          tunerTransposePartId: partId,
          tunerTransposeSemitones: semitones,
        });
      }
    },
    [transposePartOptions, userId],
  );

  const tunerTransposePartName = useMemo(() => {
    if (!tunerTransposePartId) {
      return null;
    }
    return (
      transposePartOptions.find((option) => option.id === tunerTransposePartId)
        ?.name ?? null
    );
  }, [tunerTransposePartId, transposePartOptions]);

  const isTransposeActive =
    tunerTransposeSemitones !== 0 || tunerTransposePartId !== null;

  const handleTunerReferenceA4Change = useCallback(
    (next: TunerReferenceA4Hz) => {
      setTunerReferenceA4Hz(next);
      if (userId) {
        saveTunerTransposePreferences(userId, { tunerReferenceA4Hz: next });
      }
    },
    [userId],
  );

  const transposeButtonLabel = useMemo(() => {
    if (!isTransposeActive) {
      return "Transpor";
    }
    return `Transpor: ${transposeKeyPitchClass(tunerTransposeSemitones)}`;
  }, [isTransposeActive, tunerTransposeSemitones]);

  const transposeCompactLabel = useMemo(() => {
    if (!isTransposeActive) {
      return transposeKeyPitchClass(0);
    }
    return transposeKeyPitchClass(tunerTransposeSemitones);
  }, [isTransposeActive, tunerTransposeSemitones]);

  const transposeButtonHint = useMemo(() => {
    if (!isTransposeActive) {
      return "Transpor";
    }
    const keyLabel = formatTransposeKeyWithSemitones(tunerTransposeSemitones);
    if (tunerTransposePartName) {
      return `${keyLabel} — ${tunerTransposePartName}`;
    }
    return keyLabel;
  }, [isTransposeActive, tunerTransposePartName, tunerTransposeSemitones]);

  const toggleTuner = useCallback(() => {
    setTunerOpen((current) => {
      const next = !current;
      if (next) {
        setMobileToolbarPanel(null);
        setMetronomeOpen(false);
      }
      return next;
    });
  }, []);

  const toggleRecorder = useCallback(() => {
    setRecorderOpen((current) => {
      const next = !current;
      if (next) {
        setMobileToolbarPanel(null);
      }
      return next;
    });
  }, []);

  const canRecord = Boolean(recordingContext && userId) && !recorderEmbedded;
  // Com uma gravação em andamento a barra fica sempre visível, mesmo que tenha começado em outra tela.
  const recorderBarVisible =
    canRecord && (recorderOpen || recordingSession.isMicrophoneClaimed);
  const getCurrentRecordingPage = useCallback(() => currentPageRef.current, []);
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

  /** Visible-layer annotations, kept current below once display annotations are known. */
  const deliveryAnnotationsRef = useRef<PdfAnnotation[]>([]);
  const deliveryCacheRef = useRef<{
    pdf: pdfjs.PDFDocumentProxy;
    annotations: PdfAnnotation[];
    bytes: Promise<Uint8Array>;
  } | null>(null);

  /** PDF bytes for share, download and print: active annotation layers are drawn in. */
  const resolveDeliveryBytes = useCallback((): Promise<Uint8Array> | null => {
    if (!pdf) {
      return null;
    }
    const annotations = deliveryAnnotationsRef.current;
    const cached = deliveryCacheRef.current;
    if (cached && cached.pdf === pdf && cached.annotations === annotations) {
      return cached.bytes;
    }

    const bytes = (async () => {
      const original = await pdf.getData();
      if (annotations.length === 0) {
        return original;
      }
      try {
        return await buildAnnotatedPdf(original, annotations);
      } catch (error) {
        console.error(
          "[pdf-export] Não foi possível incluir as anotações no PDF.",
          error,
        );
        return original;
      }
    })();
    deliveryCacheRef.current = { pdf, annotations, bytes };
    return bytes;
  }, [pdf]);

  const handleShare = useCallback(() => {
    const bytes = allowDownload ? resolveDeliveryBytes() : null;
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
  }, [allowDownload, resolveDeliveryBytes, readerInfo?.downloadName]);

  const handleDownload = useCallback(async () => {
    const bytes = allowDownload ? resolveDeliveryBytes() : null;
    if (!bytes) {
      return;
    }
    downloadPdfBytes(await bytes, readerInfo?.downloadName);
  }, [allowDownload, resolveDeliveryBytes, readerInfo?.downloadName]);

  const handlePrint = useCallback(() => {
    const bytes = allowDownload ? resolveDeliveryBytes() : null;
    if (!bytes) {
      return;
    }
    void bytes.then(printPdfBytes).catch(() => {});
  }, [allowDownload, resolveDeliveryBytes]);

  const clearLaserStrokes = useCallback(() => {
    laserTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    laserTimeoutsRef.current.clear();
    setLaserStrokes([]);
  }, []);

  const scheduleLaserTimeout = useCallback(
    (callback: () => void, delayMs: number) => {
      const timeoutId = setTimeout(() => {
        laserTimeoutsRef.current.delete(timeoutId);
        callback();
      }, delayMs);
      laserTimeoutsRef.current.add(timeoutId);
    },
    [],
  );

  useEffect(
    () => () => {
      laserTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    },
    [],
  );

  const enterAnnotationMode = useCallback(() => {
    setMetronomeOpen(false);
    setTunerOpen(false);
    setDraftAnnotations([]);
    setPendingDeletionIds([]);
    pointerActiveRef.current = false;
    setPointerActive(false);
    clearLaserStrokes();
    setInteractionMode("pen");
    if (userId) {
      setAnnotationToolPrefs(loadAnnotationToolPreferences(userId));
    }
    hasAnnotatedRef.current = false;
    setSaveStatus("idle");
    setSessionUndoStack([]);
    setIsAnnotating(true);
    setMobileToolbarPanel(null);
    setPageNavBarVisible(false);
  }, [clearLaserStrokes, userId]);

  const handleLayerEdit = useCallback(
    (editValue: string) => {
      handleEditLayerChange(editValue);
      if (!isAnnotatingRef.current) {
        enterAnnotationMode();
      }
    },
    [handleEditLayerChange, enterAnnotationMode],
  );

  const handleCreateLayer = useCallback(() => {
    if (!onManageDirectedSet) {
      return;
    }
    onManageDirectedSet({
      activeDirectedSetId: activeEditLayerValue.startsWith("directed:")
        ? activeEditLayerValue.slice("directed:".length)
        : null,
    });
  }, [onManageDirectedSet, activeEditLayerValue]);

  const exitAnnotationMode = useCallback(async (): Promise<boolean> => {
    if (exitingAnnotationRef.current) {
      return false;
    }
    exitingAnnotationRef.current = true;

    try {
      const flushers = [...editorFlushersRef.current];
      if (flushers.length > 0) {
        flushSync(() => {
          for (const flush of flushers) {
            flush();
          }
        });
      }

      if (autoSaveTimeoutRef.current !== null) {
        window.clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }

      const needsSave =
        hasPendingAnnotationChanges(
          draftAnnotationsRef.current,
          pendingDeletionIdsRef.current,
          pendingUpdatesRef.current,
        ) || isSavingRef.current;

      if (needsSave) {
        setAnnotationExitProgress({ completed: 0, total: 0 });
        let saved = true;
        while (
          hasPendingAnnotationChanges(
            draftAnnotationsRef.current,
            pendingDeletionIdsRef.current,
            pendingUpdatesRef.current,
          ) ||
          isSavingRef.current
        ) {
          if (isSavingRef.current && saveDoneRef.current) {
            saved = await saveDoneRef.current;
            if (!saved) {
              break;
            }
            continue;
          }

          if (
            !hasPendingAnnotationChanges(
              draftAnnotationsRef.current,
              pendingDeletionIdsRef.current,
              pendingUpdatesRef.current,
            )
          ) {
            saved = true;
            break;
          }

          saved = await persistDraftChangesRef.current((progress) => {
            setAnnotationExitProgress(progress);
          });
          if (!saved) {
            break;
          }
        }

        if (!saved) {
          setAnnotationExitProgress(null);
          return false;
        }
      }

      if (savedIndicatorTimeoutRef.current !== null) {
        window.clearTimeout(savedIndicatorTimeoutRef.current);
        savedIndicatorTimeoutRef.current = null;
      }
      isSavingRef.current = false;
      saveQueuedRef.current = false;
      hasAnnotatedRef.current = false;
      setSaveStatus("idle");
      setSessionUndoStack([]);
      isAnnotatingRef.current = false;
      setIsAnnotating(false);
      setDraftAnnotations([]);
      setPendingDeletionIds([]);
      setPendingUpdates({});
      clearLaserStrokes();
      setMobileToolbarPanel(null);
      setAnnotationExitProgress(null);
      return true;
    } finally {
      exitingAnnotationRef.current = false;
    }
  }, [clearLaserStrokes]);

  const handleTogglePointer = useCallback(async () => {
    if (pointerActiveRef.current) {
      pointerActiveRef.current = false;
      setPointerActive(false);
      clearLaserStrokes();
      return;
    }

    if (isAnnotatingRef.current) {
      const exited = await exitAnnotationMode();
      if (!exited) {
        return;
      }
    }

    pointerActiveRef.current = true;
    setPointerActive(true);
  }, [clearLaserStrokes, exitAnnotationMode]);

  useEffect(() => {
    let cancelled = false;
    const resolvedInitialPage = Math.max(1, initialPage);

    if (preloadedPdf) {
      const previous = loadedDocumentRef.current;
      if (
        previous?.pdf === preloadedPdf &&
        previous.initialPage === resolvedInitialPage &&
        previous.entryDirection === entryDirection
      ) {
        return;
      }

      loadedDocumentRef.current = {
        pdf: preloadedPdf,
        initialPage: resolvedInitialPage,
        entryDirection,
      };
      setError(null);
      setPdf(preloadedPdf);
      setNumPages(preloadedPdf.numPages);
      setCurrentPage(Math.min(resolvedInitialPage, preloadedPdf.numPages));
      setShouldAnimate(Boolean(entryDirection));
      setSlideDirection(entryDirection ?? "next");
      setLoading(false);
      return;
    }

    loadedDocumentRef.current = null;

    const loadingTask = openPdfDocument({ url });
    wirePdfDownloadProgress(loadingTask, reportDownloadProgress);

    setLoading(true);
    setError(null);
    setPdf(null);
    setNumPages(0);
    setCurrentPage(resolvedInitialPage);
    setShouldAnimate(Boolean(entryDirection));
    setSlideDirection(entryDirection ?? "next");

    loadingTask.promise
      .then((document) => {
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        setPdf(document);
        setNumPages(document.numPages);
        setCurrentPage(Math.min(resolvedInitialPage, document.numPages));
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setError(
          "Não foi possível carregar a partitura. Verifique a conexão ou baixe o arquivo para uso offline.",
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [url, preloadedPdf, initialPage, entryDirection, reportDownloadProgress]);

  const getViewportElement = useCallback(() => {
    return navigation === "horizontal"
      ? viewportRef.current
      : scrollRef.current;
  }, [navigation]);

  const {
    pan,
    isGesturing,
    isZoomed,
    displayScale,
    visualScaleRatio,
    resetPan,
  } = usePdfViewportGestures({
    viewportRef: navigation === "horizontal" ? viewportRef : scrollRef,
    contentRef,
    renderScale: scale,
    setRenderScale: setScale,
    fitScale,
    navigation,
    lockPageGestures: pageGestureLock,
    enabled: Boolean(pdf) && numPages > 0,
    onDoubleTap: () => doubleTapFitRef.current(),
    onSingleTap: (point) => viewportSingleTapRef.current(point),
  });

  const visiblePages = usePdfVisiblePages(
    scrollRef,
    numPages,
    currentPage,
    navigation === "vertical" && Boolean(pdf) && numPages > 0,
  );

  const [currentPageBaseLayout, setCurrentPageBaseLayout] =
    useState<PageLayoutSize | null>(null);

  useEffect(() => {
    if (!pdf) {
      setCurrentPageBaseLayout(null);
      return;
    }

    let cancelled = false;
    void getBasePageLayout(pdf, currentPage).then((layout) => {
      if (!cancelled) {
        setCurrentPageBaseLayout(layout);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pdf, currentPage]);

  const pageRenderWidth = currentPageBaseLayout
    ? currentPageBaseLayout.width * displayScale
    : 800;

  const contentTransformStyle = useMemo(
    () => ({
      transform:
        visualScaleRatio !== 1
          ? `translate(${pan.x}px, ${pan.y}px) scale(${visualScaleRatio})`
          : `translate(${pan.x}px, ${pan.y}px)`,
      transformOrigin:
        navigation === "horizontal" ? "center center" : "top left",
      willChange: "transform" as const,
    }),
    [navigation, pan.x, pan.y, visualScaleRatio],
  );

  const applyFitScale = useCallback(
    (next: number, force = false) => {
      setFitScale(next);
      if (force || !isScaleZoomed(scaleRef.current, fitScaleRef.current)) {
        setScale(next);
        resetPan();
      }
    },
    [resetPan],
  );

  // Content detection works as a buffer: the page being accessed (and, in
  // vertical mode, the visible ones) goes first, then the following pages in
  // order. Each page keeps its own crop.
  const visiblePagesKey = [...visiblePages].sort((a, b) => a - b).join(",");
  useEffect(() => {
    if (!pdf || numPages === 0 || !detectContent) {
      return;
    }
    let cancelled = false;
    const queue: number[] = [];
    const enqueue = (pageNumber: number) => {
      if (
        pageNumber >= 1 &&
        pageNumber <= numPages &&
        !queue.includes(pageNumber)
      ) {
        queue.push(pageNumber);
      }
    };
    enqueue(currentPage);
    if (navigation === "vertical" && visiblePagesKey) {
      visiblePagesKey.split(",").forEach((page) => enqueue(Number(page)));
    }
    for (
      let pageNumber = currentPage + 1;
      pageNumber <= numPages;
      pageNumber += 1
    ) {
      enqueue(pageNumber);
    }
    void (async () => {
      // Pages detected elsewhere (e.g. by the fit) still need a re-render.
      if (queue.some((pageNumber) => peekPageContentRect(pdf, pageNumber))) {
        setContentRectsVersion((version) => version + 1);
      }
      for (const pageNumber of queue) {
        if (peekPageContentRect(pdf, pageNumber)) {
          continue;
        }
        await getPageContentRect(pdf, pageNumber);
        if (cancelled) {
          return;
        }
        setContentRectsVersion((version) => version + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, numPages, detectContent, currentPage, navigation, visiblePagesKey]);

  // Read by the fit calculation, which is declared before the annotations are.
  const annotationsByPageRef = useRef<
    ReadonlyMap<number, readonly PdfAnnotation[]>
  >(new Map());
  // Visible cover annotations hide content, so detection ignores what they cover.
  const visibleCoversByPageRef = useRef<
    ReadonlyMap<number, readonly PdfAnnotation[]>
  >(new Map());

  /** The page's crop; null while its detection is still pending. */
  const contentCropForPage = useCallback(
    (
      pageNumber: number,
      annotations?: readonly PdfAnnotation[],
    ): PageContentRect | null => {
      if (!detectContent || !pdf) {
        return FULL_PAGE_RECT;
      }
      return peekPageContentRect(pdf, pageNumber, annotations) ?? null;
    },
    // contentRectsVersion re-creates the callback as pages settle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [detectContent, pdf, contentRectsVersion],
  );

  const computeFitScale = useCallback(
    async (mode: "width" | "page") => {
      if (!pdf) {
        return null;
      }

      const container = getViewportElement();
      if (!container) {
        return null;
      }

      const fitPageNumber = currentPageRef.current;
      const page = await pdf.getPage(fitPageNumber);
      const fullViewport = page.getViewport({ scale: 1 });
      // The accessed page waits for its own detection before fitting.
      const detectedRect = detectContent
        ? await getPageContentRect(
            pdf,
            fitPageNumber,
            visibleCoversByPageRef.current.get(fitPageNumber),
          )
        : null;
      if (detectedRect) {
        setContentRectsVersion((version) => version + 1);
      }
      const crop = detectedRect
        ? cropForPage(
            detectedRect,
            annotationsBoundsRect(
              annotationsByPageRef.current.get(fitPageNumber) ?? [],
              fullViewport.width / fullViewport.height,
            ),
          )
        : FULL_PAGE_RECT;
      const viewport = {
        width: fullViewport.width * crop.width,
        height: fullViewport.height * crop.height,
      };
      // In vertical mode the fitted pages always scroll, but the scrollbar may
      // not exist yet when fitting (e.g. right after switching modes); reserve it.
      const reservedScrollbar =
        navigation === "vertical" &&
        container.scrollHeight <= container.clientHeight
          ? measureScrollbarWidth()
          : 0;
      const containerWidth = container.clientWidth - 16 - reservedScrollbar;
      const containerHeight = container.clientHeight - 16;
      if (containerWidth <= 0 || viewport.width <= 0) {
        return null;
      }

      if (mode === "width") {
        return containerWidth / viewport.width;
      }

      if (containerHeight <= 0 || viewport.height <= 0) {
        return null;
      }

      return Math.min(
        containerWidth / viewport.width,
        containerHeight / viewport.height,
      );
    },
    [pdf, getViewportElement, navigation, detectContent],
  );

  const fitToWidth = useCallback(
    async (force = false) => {
      const next = await computeFitScale("width");
      if (next == null) {
        return;
      }
      applyFitScale(next, force);
    },
    [applyFitScale, computeFitScale],
  );

  const fitToPage = useCallback(
    async (force = false) => {
      const next = await computeFitScale("page");
      if (next == null) {
        return;
      }
      applyFitScale(next, force);
    },
    [applyFitScale, computeFitScale],
  );

  const handleDoubleTapFit = useCallback(async () => {
    const [widthScale, pageScale] = await Promise.all([
      computeFitScale("width"),
      computeFitScale("page"),
    ]);
    if (widthScale == null || pageScale == null) {
      return;
    }

    if (
      nextDoubleTapFitMode(scaleRef.current, widthScale, pageScale) === "page"
    ) {
      await fitToPage(true);
      return;
    }

    await fitToWidth(true);
  }, [computeFitScale, fitToPage, fitToWidth]);
  doubleTapFitRef.current = () => {
    void handleDoubleTapFit();
  };

  useEffect(() => {
    if (!pdf || numPages === 0) {
      return;
    }

    if (navigation === "horizontal") {
      void fitToPage();
      return;
    }

    void fitToWidth();
  }, [pdf, numPages, navigation, isAnnotating, fitToPage, fitToWidth]);

  useEffect(() => {
    if (!pdf || numPages === 0 || navigation !== "horizontal") {
      return;
    }

    void fitToPage();
  }, [pdf, numPages, navigation, currentPage, fitToPage]);

  useEffect(() => {
    if (!pdf || numPages === 0) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout>;
    const handleResize = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        if (navigation === "horizontal") {
          void fitToPage();
        } else {
          void fitToWidth();
        }
      }, 150);
    };

    window.addEventListener("resize", handleResize);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", handleResize);
    };
  }, [pdf, numPages, navigation, fitToPage, fitToWidth]);

  useEffect(() => {
    resetPan();
  }, [navigation, resetPan]);

  useEffect(() => {
    if (navigation === "horizontal") {
      resetPan();
    }
  }, [currentPage, navigation, resetPan]);

  const scrollVerticalToPageProgrammatically = useCallback(
    (pageNumber: number) => {
      const container = scrollRef.current;
      if (!container) {
        return;
      }

      verticalProgrammaticScrollRef.current = true;
      scrollVerticalToPage(container, pageNumber);
      window.setTimeout(() => {
        verticalProgrammaticScrollRef.current = false;
      }, 150);
    },
    [],
  );

  useEffect(() => {
    if (navigation !== "vertical" || !pdf || numPages === 0) {
      return;
    }

    // O zoom de ajuste e o recorte das margens chegam depois do carregamento e
    // mudam a altura das páginas: realinha ao topo da página inicial enquanto o
    // layout se acomoda, até o usuário mexer ou o tempo acabar.
    const container = scrollRef.current;
    const content = contentRef.current;
    const targetPage = currentPageRef.current;
    let active = true;
    const align = () => {
      if (active) {
        scrollVerticalToPageProgrammatically(targetPage);
      }
    };
    const stop = () => {
      active = false;
    };
    const timeoutId = window.setTimeout(align, 0);
    const stopTimeoutId = window.setTimeout(stop, 2500);
    const observer = content ? new ResizeObserver(align) : null;
    if (content && observer) {
      observer.observe(content);
    }
    const userEvents = [
      "wheel",
      "touchstart",
      "pointerdown",
      "keydown",
    ] as const;
    userEvents.forEach((type) =>
      container?.addEventListener(type, stop, { passive: true }),
    );
    window.addEventListener("keydown", stop);

    return () => {
      active = false;
      clearTimeout(timeoutId);
      clearTimeout(stopTimeoutId);
      observer?.disconnect();
      userEvents.forEach((type) => container?.removeEventListener(type, stop));
      window.removeEventListener("keydown", stop);
    };
  }, [navigation, pdf, numPages, url, scrollVerticalToPageProgrammatically]);

  useEffect(() => {
    if (navigation !== "vertical" || !pdf || numPages === 0) {
      return;
    }

    const container = scrollRef.current;
    if (!container) {
      return;
    }

    let frameId = 0;
    const onScroll = () => {
      if (verticalProgrammaticScrollRef.current || frameId !== 0) {
        return;
      }

      frameId = requestAnimationFrame(() => {
        frameId = 0;
        if (verticalProgrammaticScrollRef.current) {
          return;
        }

        const nextPage = resolveScrollVisiblePage(container);
        setCurrentPage((page) => {
          if (page === nextPage) {
            return page;
          }

          currentPageRef.current = nextPage;
          return nextPage;
        });
      });
    };

    container.addEventListener("scroll", onScroll, { passive: true });

    const initialSyncFrameId = requestAnimationFrame(() => {
      if (verticalProgrammaticScrollRef.current) {
        return;
      }

      const nextPage = resolveScrollVisiblePage(container);
      setCurrentPage((page) => {
        if (page === nextPage) {
          return page;
        }

        currentPageRef.current = nextPage;
        return nextPage;
      });
    });

    return () => {
      container.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(initialSyncFrameId);
      if (frameId !== 0) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [navigation, pdf, numPages]);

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

    const frameId = requestAnimationFrame(() => {
      if (navigation === "horizontal") {
        void fitToPage();
      } else {
        void fitToWidth();
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [isFullscreen, pdf, navigation, fitToPage, fitToWidth]);

  useEffect(() => {
    if (!isFullscreen) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      if (fullscreenControlsVisible) {
        setFullscreenControlsVisible(false);
      } else {
        exitFullscreen();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen, fullscreenControlsVisible, exitFullscreen]);

  const navigateHorizontal = useCallback(
    (direction: "next" | "prev") => {
      if (isAnnotating) {
        return;
      }

      if (direction === "prev") {
        if (currentPage <= 1) {
          return;
        }
        const targetPage = currentPage - 1;
        if (navigation === "horizontal") {
          setShouldAnimate(true);
          setSlideDirection("prev");
          setHorizontalSlideKey((key) => key + 1);
          currentPageRef.current = targetPage;
          setCurrentPage(targetPage);
        } else {
          setShouldAnimate(false);
          currentPageRef.current = targetPage;
          setCurrentPage(targetPage);
          requestAnimationFrame(() => {
            scrollVerticalToPageProgrammatically(targetPage);
          });
        }
        return;
      }

      if (currentPage >= numPages) {
        return;
      }
      const targetPage = currentPage + 1;
      if (navigation === "horizontal") {
        setShouldAnimate(true);
        setSlideDirection("next");
        setHorizontalSlideKey((key) => key + 1);
        currentPageRef.current = targetPage;
        setCurrentPage(targetPage);
      } else {
        setShouldAnimate(false);
        currentPageRef.current = targetPage;
        setCurrentPage(targetPage);
        requestAnimationFrame(() => {
          scrollVerticalToPageProgrammatically(targetPage);
        });
      }
    },
    [
      currentPage,
      isAnnotating,
      navigation,
      numPages,
      scrollVerticalToPageProgrammatically,
    ],
  );

  const goToPreviousPage = useCallback(() => {
    if (isAnnotating) {
      return;
    }
    if (currentPage <= 1) {
      if (navigation === "horizontal" && playlist?.canGoPrevious) {
        flushPendingAnnotationChangesRef.current();
        playlist.onContinueToPreviousItem();
      }
      return;
    }
    navigateHorizontal("prev");
  }, [currentPage, isAnnotating, navigateHorizontal, navigation, playlist]);

  const goToNextPage = useCallback(() => {
    if (isAnnotating) {
      return;
    }
    if (currentPage >= numPages) {
      if (navigation === "horizontal" && playlist?.canGoNext) {
        flushPendingAnnotationChangesRef.current();
        playlist.onContinueToNextItem();
      }
      return;
    }
    navigateHorizontal("next");
  }, [
    currentPage,
    isAnnotating,
    numPages,
    navigateHorizontal,
    navigation,
    playlist,
  ]);

  const flushPendingAnnotationChanges = useCallback(() => {
    const flushers = [...editorFlushersRef.current];
    if (flushers.length > 0) {
      flushSync(() => {
        for (const flush of flushers) {
          flush();
        }
      });
    }

    if (autoSaveTimeoutRef.current !== null) {
      window.clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }

    if (
      draftAnnotationsRef.current.length > 0 ||
      pendingDeletionIdsRef.current.length > 0 ||
      Object.keys(pendingUpdatesRef.current).length > 0
    ) {
      void persistDraftChangesRef.current();
    }
  }, []);
  flushPendingAnnotationChangesRef.current = flushPendingAnnotationChanges;

  const goToPage = useCallback(
    (targetPage: number) => {
      const page = Math.min(Math.max(1, targetPage), numPages);
      if (page === currentPage) {
        return;
      }

      flushPendingAnnotationChanges();

      if (navigation === "horizontal") {
        setShouldAnimate(true);
        setSlideDirection(page > currentPage ? "next" : "prev");
        setHorizontalSlideKey((key) => key + 1);
        currentPageRef.current = page;
        setCurrentPage(page);
        resetPan();
        return;
      }

      setShouldAnimate(false);
      currentPageRef.current = page;
      setCurrentPage(page);
      requestAnimationFrame(() => {
        scrollVerticalToPageProgrammatically(page);
      });
    },
    [
      currentPage,
      flushPendingAnnotationChanges,
      navigation,
      numPages,
      resetPan,
      scrollVerticalToPageProgrammatically,
    ],
  );

  const goToPageRef = useRef(goToPage);
  goToPageRef.current = goToPage;
  const handledPageRequestRef = useRef<number | null>(null);

  useEffect(() => {
    if (pdf) {
      onPageChange?.(currentPage);
    }
  }, [currentPage, onPageChange, pdf]);

  useEffect(() => {
    if (
      !pageRequest ||
      !pdf ||
      handledPageRequestRef.current === pageRequest.nonce
    ) {
      return;
    }
    handledPageRequestRef.current = pageRequest.nonce;
    goToPageRef.current(pageRequest.page);
  }, [pageRequest, pdf]);

  const goToFirstPage = useCallback(() => {
    goToPage(1);
  }, [goToPage]);

  const closePageNavBar = useCallback(() => {
    setPageNavBarVisible(false);
  }, []);

  const openTocPanel = useCallback(() => {
    setTocPanelOpen(true);
    closePageNavBar();
  }, [closePageNavBar]);

  const showTocButton = sortedTocEntries.length > 0 || canManageToc;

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

  const goToShortcut = useCallback(
    (shortcut: PdfNavigationShortcut) => {
      if (isAnnotating || shortcutPickRequest != null) {
        return;
      }

      const targetPage = Math.min(
        Math.max(1, shortcut.targetPageNumber),
        numPages,
      );
      setShouldAnimate(false);
      currentPageRef.current = targetPage;
      startShortcutTargetPulse(shortcut.id);

      if (navigation === "horizontal") {
        setCurrentPage(targetPage);
        resetPan();
        return;
      }

      setCurrentPage(targetPage);
      resetPan();
      requestAnimationFrame(() => {
        const container = scrollRef.current;
        const pageEl = container?.querySelector(
          `[data-page-number="${targetPage}"]`,
        ) as HTMLElement | null;
        if (!container || !pageEl) {
          return;
        }
        const offsetY =
          shortcut.targetY != null
            ? pageEl.offsetHeight * shortcut.targetY
            : pageEl.offsetHeight * 0.5;
        const offsetX =
          shortcut.targetX != null
            ? pageEl.offsetWidth * shortcut.targetX
            : pageEl.offsetWidth * 0.5;
        container.scrollTop = Math.max(
          0,
          pageEl.offsetTop + offsetY - SHORTCUT_TARGET_TOP_OFFSET_PX,
        );
        container.scrollLeft = Math.max(
          0,
          pageEl.offsetLeft + offsetX - container.clientWidth / 2,
        );
      });
    },
    [
      isAnnotating,
      shortcutPickRequest,
      numPages,
      navigation,
      resetPan,
      startShortcutTargetPulse,
    ],
  );

  const goToTocEntry = useCallback(
    (entry: PieceFileTocEntry) => {
      if (shortcutPickRequest != null || tocPickActive) {
        return;
      }

      const targetPage = Math.min(
        Math.max(1, entry.targetPageNumber),
        numPages,
      );
      if (targetPage !== currentPage) {
        flushPendingAnnotationChanges();
      }
      setShouldAnimate(false);
      currentPageRef.current = targetPage;
      setCurrentPage(targetPage);
      resetPan();

      if (navigation !== "horizontal") {
        requestAnimationFrame(() => {
          const container = scrollRef.current;
          const pageEl = container?.querySelector(
            `[data-page-number="${targetPage}"]`,
          ) as HTMLElement | null;
          if (!container || !pageEl) {
            return;
          }
          const offsetY =
            entry.targetY != null
              ? pageEl.offsetHeight * entry.targetY
              : pageEl.offsetHeight * 0.5;
          const offsetX =
            entry.targetX != null
              ? pageEl.offsetWidth * entry.targetX
              : pageEl.offsetWidth * 0.5;
          container.scrollTop =
            pageEl.offsetTop + offsetY - container.clientHeight / 2;
          container.scrollLeft = Math.max(
            0,
            pageEl.offsetLeft + offsetX - container.clientWidth / 2,
          );
        });
      }
    },
    [
      currentPage,
      flushPendingAnnotationChanges,
      shortcutPickRequest,
      tocPickActive,
      numPages,
      navigation,
      resetPan,
    ],
  );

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

  const handleViewportSingleTap = useCallback(
    (point: { x: number; y: number }) => {
      if (pageGestureLock || shortcutPickRequest != null || tocPickActive) {
        return;
      }

      const hit = document.elementFromPoint(point.x, point.y);
      if (isInteractivePointerTarget(hit)) {
        return;
      }

      const viewport = getViewportElement();
      if (!viewport) {
        return;
      }

      const rect = viewport.getBoundingClientRect();
      const relativeY = point.y - rect.top;
      const bottomZoneTop =
        viewport.clientHeight * (1 - PAGE_NAV_BAR_BOTTOM_ZONE_RATIO);
      const inBottomHalf = relativeY >= bottomZoneTop;

      if (!isZoomed && inBottomHalf) {
        setPageNavBarVisible((current) => !current);
        return;
      }

      if (isFullscreen) {
        setFullscreenControlsVisible((current) => !current);
      }
    },
    [
      getViewportElement,
      pageGestureLock,
      isFullscreen,
      isZoomed,
      navigation,
      shortcutPickRequest,
      tocPickActive,
    ],
  );
  viewportSingleTapRef.current = handleViewportSingleTap;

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

  useEffect(() => {
    if (isAnnotating) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (shortcutPickRequest != null || tocPickActive) {
        if (isNextPageKey(event.key)) {
          event.preventDefault();
          navigateHorizontal("next");
        } else if (isPrevPageKey(event.key)) {
          event.preventDefault();
          navigateHorizontal("prev");
        } else if (event.key === "Escape") {
          event.preventDefault();
          setShortcutPickRequest(null);
          setTocPickActive(false);
        }
        return;
      }

      if (
        allowDownload &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "p"
      ) {
        event.preventDefault();
        handlePrint();
        return;
      }

      const shortcutIndex = Number.parseInt(event.key, 10);
      if (
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        shortcutIndex >= 1 &&
        shortcutIndex <= 9
      ) {
        const shortcut = sortedNavigationShortcuts[shortcutIndex - 1];
        if (shortcut) {
          event.preventDefault();
          goToShortcut(shortcut);
          return;
        }
      }

      if (playlist && event.shiftKey) {
        if (isNextPageKey(event.key)) {
          event.preventDefault();
          goToNextItem();
          return;
        }
        if (isPrevPageKey(event.key)) {
          event.preventDefault();
          goToPreviousItem();
          return;
        }
      }

      if (isNextPageKey(event.key)) {
        event.preventDefault();
        goToNextPage();
      } else if (isPrevPageKey(event.key)) {
        event.preventDefault();
        goToPreviousPage();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isAnnotating,
    shortcutPickRequest,
    tocPickActive,
    navigateHorizontal,
    goToNextPage,
    goToPreviousPage,
    goToShortcut,
    sortedNavigationShortcuts,
    playlist,
    goToNextItem,
    goToPreviousItem,
    handlePrint,
    allowDownload,
  ]);

  const handleTouchStart = useCallback(
    (event: React.TouchEvent) => {
      if (
        isFullscreen ||
        isZoomed ||
        isGesturing ||
        event.touches.length !== 1
      ) {
        return;
      }
      if (isInteractivePointerTarget(event.target)) {
        return;
      }

      const touch = event.touches[0];
      if (!touch) {
        return;
      }
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    },
    [isFullscreen, isGesturing, isZoomed],
  );

  const handleFullscreenPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (!isFullscreen || pageGestureLock || isGesturing) {
        return;
      }
      if (isInteractivePointerTarget(event.target)) {
        return;
      }

      tapStartRef.current = { x: event.clientX, y: event.clientY };
    },
    [isFullscreen, pageGestureLock, isGesturing],
  );

  const handleFullscreenPointerUp = useCallback(
    (event: React.PointerEvent) => {
      if (
        !isFullscreen ||
        pageGestureLock ||
        isGesturing ||
        !tapStartRef.current
      ) {
        return;
      }

      const startX = tapStartRef.current.x;
      const startY = tapStartRef.current.y;
      tapStartRef.current = null;

      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      if (
        !isZoomed &&
        navigation === "horizontal" &&
        absX >= SWIPE_THRESHOLD_PX &&
        absX > absY
      ) {
        if (deltaX < 0) {
          goToNextPage();
        } else {
          goToPreviousPage();
        }
      }
    },
    [
      isFullscreen,
      pageGestureLock,
      isGesturing,
      isZoomed,
      navigation,
      goToNextPage,
      goToPreviousPage,
    ],
  );

  const handleTouchEnd = useCallback(
    (event: React.TouchEvent) => {
      if (
        isFullscreen ||
        navigation !== "horizontal" ||
        !touchStartRef.current ||
        pageGestureLock ||
        isZoomed ||
        isGesturing
      ) {
        return;
      }

      const touch = event.changedTouches[0];
      if (!touch) {
        touchStartRef.current = null;
        return;
      }

      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = touch.clientY - touchStartRef.current.y;
      touchStartRef.current = null;

      if (
        Math.abs(deltaX) < SWIPE_THRESHOLD_PX ||
        Math.abs(deltaX) < Math.abs(deltaY)
      ) {
        return;
      }

      if (deltaX < 0) {
        goToNextPage();
      } else {
        goToPreviousPage();
      }
    },
    [
      isFullscreen,
      navigation,
      pageGestureLock,
      isGesturing,
      isZoomed,
      goToNextPage,
      goToPreviousPage,
    ],
  );

  const persistAnnotationToolPrefs = useCallback(
    (patch: Partial<AnnotationToolPreferences>) => {
      if (userId) {
        saveAnnotationToolPreferences(userId, patch);
        setAnnotationToolPrefs(loadAnnotationToolPreferences(userId));
        return;
      }
      setAnnotationToolPrefs((current) => ({ ...current, ...patch }));
    },
    [userId],
  );

  const handlePenPresetChange = useCallback(
    (penPresetId: string) => {
      persistAnnotationToolPrefs({ penPresetId });
    },
    [persistAnnotationToolPrefs],
  );

  const handlePenStrokeWidthChange = useCallback(
    (penStrokeWidth: number) => {
      persistAnnotationToolPrefs({
        penStrokeWidth: clampStrokeWidth(penStrokeWidth, PEN_STROKE_WIDTH),
      });
    },
    [persistAnnotationToolPrefs],
  );

  const handleHighlightPresetChange = useCallback(
    (highlightPresetId: string) => {
      persistAnnotationToolPrefs({ highlightPresetId });
    },
    [persistAnnotationToolPrefs],
  );

  const handleHighlightStrokeWidthChange = useCallback(
    (highlightStrokeWidth: number) => {
      persistAnnotationToolPrefs({
        highlightStrokeWidth: clampStrokeWidth(
          highlightStrokeWidth,
          HIGHLIGHT_STROKE_WIDTH,
        ),
      });
    },
    [persistAnnotationToolPrefs],
  );

  const handleHighlightStrokeModeChange = useCallback(
    (highlightStrokeMode: HighlightStrokeMode) => {
      persistAnnotationToolPrefs({ highlightStrokeMode });
    },
    [persistAnnotationToolPrefs],
  );

  const handleCoverStrokeWidthChange = useCallback(
    (coverStrokeWidth: number) => {
      persistAnnotationToolPrefs({
        coverStrokeWidth: clampStrokeWidth(
          coverStrokeWidth,
          COVER_STROKE_WIDTH,
        ),
      });
    },
    [persistAnnotationToolPrefs],
  );

  const handleCoverDrawModeChange = useCallback(
    (coverDrawMode: CoverDrawMode) => {
      persistAnnotationToolPrefs({ coverDrawMode });
    },
    [persistAnnotationToolPrefs],
  );

  const applyLocalAnnotationUpdate = useCallback(
    (
      annotationId: string,
      input: UpdatePdfAnnotationInput,
    ): PdfAnnotation | null => {
      const draft = draftAnnotationsRef.current.find(
        (item) => item.id === annotationId,
      );
      if (draft) {
        const updated: PdfAnnotation = {
          ...draft,
          geometry: input.geometry ?? draft.geometry,
          color: input.color ?? draft.color,
          updatedAt: new Date().toISOString(),
        };
        setDraftAnnotations((current) =>
          current.map((item) => (item.id === annotationId ? updated : item)),
        );
        return updated;
      }

      const saved = annotations.find((item) => item.id === annotationId);
      if (!saved) {
        return null;
      }

      const pending = pendingUpdatesRef.current[annotationId];
      const mergedBase: PdfAnnotation = {
        ...saved,
        geometry: pending?.geometry ?? saved.geometry,
        color: pending?.color ?? saved.color,
      };
      const updated: PdfAnnotation = {
        ...mergedBase,
        geometry: input.geometry ?? mergedBase.geometry,
        color: input.color ?? mergedBase.color,
        updatedAt: new Date().toISOString(),
      };

      setPendingUpdates((current) => ({
        ...current,
        [annotationId]: {
          geometry: updated.geometry,
          color: updated.color,
        },
      }));
      return updated;
    },
    [annotations],
  );

  const displayAnnotations = useMemo(() => {
    const deleted = new Set(pendingDeletionIds);
    return [
      ...annotations
        .filter((annotation) => !deleted.has(annotation.id))
        .map((annotation) => {
          const update = pendingUpdates[annotation.id];
          if (!update) {
            return annotation;
          }
          return {
            ...annotation,
            geometry: update.geometry ?? annotation.geometry,
            color: update.color ?? annotation.color,
          };
        }),
      ...draftAnnotations,
    ];
  }, [annotations, draftAnnotations, pendingDeletionIds, pendingUpdates]);

  const deliveryAnnotations = useMemo(
    () => selectVisibleAnnotations(displayAnnotations, visibleLayers),
    [displayAnnotations, visibleLayers],
  );
  deliveryAnnotationsRef.current = deliveryAnnotations;

  // Build the annotated file while the info modal is open, so share keeps its user activation.
  const readerInfoOpen = readerInfo?.open ?? false;
  useEffect(() => {
    if (readerInfoOpen && allowDownload) {
      void resolveDeliveryBytes()?.catch(() => {});
    }
  }, [
    readerInfoOpen,
    allowDownload,
    deliveryAnnotations,
    resolveDeliveryBytes,
  ]);

  const pageSliceCacheRef = useRef<Map<number, PdfAnnotation[]>>(new Map());
  const annotationsByPage = useMemo(() => {
    const stable = stabilizePageSlices(
      displayAnnotations,
      pageSliceCacheRef.current,
    );
    pageSliceCacheRef.current = stable;
    return stable;
  }, [displayAnnotations]);
  annotationsByPageRef.current = annotationsByPage;
  const visibleCoversByPage = useMemo(() => {
    const byPage = new Map<number, PdfAnnotation[]>();
    for (const [pageNumber, pageAnnotations] of annotationsByPage) {
      const covers = pageAnnotations.filter(
        (annotation) =>
          annotation.type === "cover" &&
          isAnnotationLayerVisible(annotation, visibleLayers),
      );
      if (covers.length > 0) byPage.set(pageNumber, covers);
    }
    return byPage;
  }, [annotationsByPage, visibleLayers]);
  visibleCoversByPageRef.current = visibleCoversByPage;

  const annotationEditingFocus = useMemo((): AnnotationEditingFocus | null => {
    if (!isAnnotating) {
      return null;
    }
    if (activeLayer === "section" && activeSectionId) {
      return { layer: "section", sectionId: activeSectionId };
    }
    if (activeLayer === "directed" && activeDirectedSetId) {
      return { layer: "directed", annotationSetId: activeDirectedSetId };
    }
    return { layer: "personal" };
  }, [activeDirectedSetId, activeLayer, activeSectionId, isAnnotating]);

  const penAppearance = resolvePresetAppearance(
    "stroke",
    annotationToolPrefs.penPresetId,
    inverted,
  );
  const highlightAppearance = resolvePresetAppearance(
    "highlight",
    annotationToolPrefs.highlightPresetId,
    inverted,
  );
  const penColor = penAppearance.stroke;
  const highlightColor = highlightAppearance.stroke;
  const laserColor = resolvePresetStroke(
    "stroke",
    LASER_DEFAULT_PRESET_ID,
    inverted,
  );
  const penStrokeWidth = annotationToolPrefs.penStrokeWidth;
  const highlightStrokeWidth = annotationToolPrefs.highlightStrokeWidth;
  const highlightStrokeMode = annotationToolPrefs.highlightStrokeMode;
  const coverStrokeWidth = annotationToolPrefs.coverStrokeWidth;
  const coverDrawMode = annotationToolPrefs.coverDrawMode;
  const laserStrokeWidth = LASER_STROKE_WIDTH;

  const activeDirectedSet = directedSetOptions.find(
    (option) => option.id === activeDirectedSetId,
  );
  const canEditActiveDirectedSet = Boolean(activeDirectedSet?.canEdit);

  const annotationReadOnly =
    !userId ||
    (activeLayer === "section" && (!canEditSectionLayer || !activeSectionId)) ||
    (activeLayer === "directed" &&
      (!canEditActiveDirectedSet || !activeDirectedSetId));

  const hasUnsavedChanges =
    draftAnnotations.length > 0 ||
    pendingDeletionIds.length > 0 ||
    Object.keys(pendingUpdates).length > 0;

  const canEraseAnnotation = useCallback(
    (annotation: PdfAnnotation) => {
      if (!userId) {
        return false;
      }

      if (isDraftAnnotationId(annotation.id)) {
        return true;
      }

      if (annotation.authorUserId !== userId) {
        return false;
      }

      if (annotation.layer === "personal") {
        return true;
      }

      if (annotation.layer === "section") {
        return (
          annotation.sectionId !== null &&
          leadOptions.some((option) => option.id === annotation.sectionId)
        );
      }

      if (annotation.layer === "directed") {
        const setId = annotation.annotationSetId;
        if (!setId) {
          return false;
        }

        const matchingSet = directedSetOptions.find(
          (option) => option.id === setId,
        );
        if (matchingSet?.canEdit) {
          return true;
        }

        if (setId.startsWith("draft-set-")) {
          return directedSetOptions.some((option) => option.canEdit);
        }

        return false;
      }

      return false;
    },
    [userId, leadOptions, directedSetOptions],
  );

  const persistDraftChanges = useCallback(
    async (
      onProgress?: (progress: AnnotationSaveProgress) => void,
    ): Promise<boolean> => {
      if (!userId) {
        return false;
      }

      if (isSavingRef.current) {
        saveQueuedRef.current = true;
        return false;
      }

      const deletionsToProcess = [...pendingDeletionIdsRef.current];
      const draftsToProcess = [...draftAnnotationsRef.current];
      const updatesToProcess = { ...pendingUpdatesRef.current };

      if (
        deletionsToProcess.length === 0 &&
        draftsToProcess.length === 0 &&
        Object.keys(updatesToProcess).length === 0
      ) {
        return true;
      }

      let resolveSaveDone: (saved: boolean) => void = () => {};
      const saveDone = new Promise<boolean>((resolve) => {
        resolveSaveDone = resolve;
      });
      saveDoneRef.current = saveDone;
      isSavingRef.current = true;
      setSaveStatus("saving");

      const updateIdsToProcess = Object.keys(updatesToProcess);
      const progressTotal =
        deletionsToProcess.length +
        (draftsToProcess.length > 0 ? 1 : 0) +
        updateIdsToProcess.length;
      let progressCompleted = 0;
      const reportProgress = () => {
        onProgress?.({ completed: progressCompleted, total: progressTotal });
      };
      reportProgress();

      const draftIdsToSave = new Set(draftsToProcess.map((draft) => draft.id));
      inFlightSaveDraftIdsRef.current = draftIdsToSave;
      const deletionIdsToSave = new Set(deletionsToProcess);
      const idMapping = new Map<string, string>();
      let allSucceeded = true;

      try {
        for (const annotationId of deletionsToProcess) {
          await onAnnotationDelete(annotationId);
          progressCompleted += 1;
          reportProgress();
        }

        if (draftsToProcess.length > 0) {
          const created = await onAnnotationCreateMany(
            draftsToProcess.map(draftToCreateInput),
          );
          progressCompleted += 1;
          reportProgress();
          if (!created || created.length !== draftsToProcess.length) {
            allSucceeded = false;
          } else {
            draftsToProcess.forEach((draft, index) => {
              const saved = created[index];
              if (saved) {
                idMapping.set(draft.id, saved.id);
              }
            });
          }
        }

        for (const annotationId of updateIdsToProcess) {
          const updated = await onAnnotationUpdate(
            annotationId,
            updatesToProcess[annotationId]!,
          );
          if (!updated) {
            allSucceeded = false;
            break;
          }
          progressCompleted += 1;
          reportProgress();
        }

        if (allSucceeded) {
          const undoneDuringSave = undoneDuringSaveDraftIdsRef.current;
          const deletionIdsFromUndoneSave = new Set<string>();
          for (const draftId of undoneDuringSave) {
            const savedId = idMapping.get(draftId);
            if (savedId) {
              deletionIdsFromUndoneSave.add(savedId);
            }
          }
          undoneDuringSaveDraftIdsRef.current = new Set();

          draftAnnotationsRef.current = draftAnnotationsRef.current.filter(
            (draft) => !draftIdsToSave.has(draft.id),
          );
          pendingDeletionIdsRef.current = pendingDeletionIdsRef.current.filter(
            (annotationId) => !deletionIdsToSave.has(annotationId),
          );
          for (const annotationId of deletionIdsFromUndoneSave) {
            if (!pendingDeletionIdsRef.current.includes(annotationId)) {
              pendingDeletionIdsRef.current = [
                ...pendingDeletionIdsRef.current,
                annotationId,
              ];
            }
          }
          const nextPendingUpdates = { ...pendingUpdatesRef.current };
          for (const annotationId of updateIdsToProcess) {
            delete nextPendingUpdates[annotationId];
          }
          pendingUpdatesRef.current = nextPendingUpdates;

          setPendingDeletionIds((current) => {
            const next = current.filter(
              (annotationId) => !deletionIdsToSave.has(annotationId),
            );
            for (const annotationId of deletionIdsFromUndoneSave) {
              if (!next.includes(annotationId)) {
                next.push(annotationId);
              }
            }
            return next;
          });
          setDraftAnnotations((current) =>
            current.filter((draft) => !draftIdsToSave.has(draft.id)),
          );
          setPendingUpdates((current) => {
            const next = { ...current };
            for (const annotationId of updateIdsToProcess) {
              delete next[annotationId];
            }
            return next;
          });

          if (idMapping.size > 0) {
            setSessionUndoStack((stack) =>
              stack.map((entry) => {
                if (entry.kind === "create") {
                  const mappedId = idMapping.get(entry.annotationId);
                  return mappedId
                    ? { kind: "create", annotationId: mappedId }
                    : entry;
                }

                if (entry.kind === "delete" && entry.wasDraft) {
                  const mappedId = idMapping.get(entry.annotation.id);
                  if (mappedId) {
                    return {
                      kind: "delete",
                      wasDraft: false,
                      annotation: { ...entry.annotation, id: mappedId },
                    };
                  }
                }

                return entry;
              }),
            );
          }

          if (savedIndicatorTimeoutRef.current !== null) {
            window.clearTimeout(savedIndicatorTimeoutRef.current);
          }
          setSaveStatus("saved");
          savedIndicatorTimeoutRef.current = window.setTimeout(() => {
            savedIndicatorTimeoutRef.current = null;
            setSaveStatus("idle");
          }, SAVED_INDICATOR_MS);
        } else {
          undoneDuringSaveDraftIdsRef.current = new Set();
          setSaveStatus("error");
        }
      } catch {
        allSucceeded = false;
        undoneDuringSaveDraftIdsRef.current = new Set();
        setSaveStatus("error");
      }

      inFlightSaveDraftIdsRef.current = new Set();
      isSavingRef.current = false;

      const shouldRetry =
        saveQueuedRef.current ||
        pendingDeletionIdsRef.current.some(
          (id) => !deletionIdsToSave.has(id),
        ) ||
        draftAnnotationsRef.current.some(
          (draft) => !draftIdsToSave.has(draft.id),
        ) ||
        Object.keys(pendingUpdatesRef.current).some(
          (annotationId) => !(annotationId in updatesToProcess),
        );
      saveQueuedRef.current = false;

      resolveSaveDone(allSucceeded);

      if (shouldRetry) {
        void persistDraftChangesRef.current();
      }

      if (saveDoneRef.current === saveDone) {
        saveDoneRef.current = null;
      }

      return allSucceeded;
    },
    [userId, onAnnotationDelete, onAnnotationCreateMany, onAnnotationUpdate],
  );
  persistDraftChangesRef.current = persistDraftChanges;

  useEffect(() => {
    if (!userId) {
      return;
    }

    if (!hasUnsavedChanges) {
      setSaveStatus((current) => (current === "pending" ? "idle" : current));
      return;
    }

    setSaveStatus((current) => (current === "saving" ? current : "pending"));

    autoSaveTimeoutRef.current = window.setTimeout(() => {
      autoSaveTimeoutRef.current = null;
      void persistDraftChangesRef.current();
    }, AUTO_SAVE_DEBOUNCE_MS);

    return () => {
      if (autoSaveTimeoutRef.current !== null) {
        window.clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }
    };
  }, [
    draftAnnotations,
    pendingDeletionIds,
    pendingUpdates,
    hasUnsavedChanges,
    userId,
    persistDraftChanges,
  ]);

  useEffect(() => {
    const flushPendingAnnotations = () => {
      flushPendingAnnotationChangesRef.current();
    };

    window.addEventListener("pagehide", flushPendingAnnotations);
    return () => {
      window.removeEventListener("pagehide", flushPendingAnnotations);
      if (autoSaveTimeoutRef.current !== null) {
        window.clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }
      if (savedIndicatorTimeoutRef.current !== null) {
        window.clearTimeout(savedIndicatorTimeoutRef.current);
      }
      flushPendingAnnotations();
    };
  }, []);

  const addDraftAnnotation = useCallback(
    (input: Omit<CreatePdfAnnotationInput, "pieceFileId">) => {
      if (!userId) {
        return;
      }
      const draft = createDraftAnnotation(input, userId);
      hasAnnotatedRef.current = true;
      setDraftAnnotations((current) => {
        const next = [...current, draft];
        draftAnnotationsRef.current = next;
        return next;
      });
      setSessionUndoStack((current) => [
        ...current,
        { kind: "create", annotationId: draft.id },
      ]);
      return draft.id;
    },
    [userId],
  );

  const handleStrokeComplete = useCallback(
    (pageNumber: number, geometry: StrokeGeometry) => {
      if (annotationReadOnly) {
        return;
      }

      addDraftAnnotation({
        pageNumber,
        layer: activeLayer,
        type: "stroke",
        geometry: simplifyPenStrokeGeometry(geometry),
        color: formatPresetColor(annotationToolPrefs.penPresetId),
        sectionId: activeLayer === "section" ? activeSectionId : null,
        annotationSetId:
          activeLayer === "directed" ? activeDirectedSetId : null,
      });
    },
    [
      annotationToolPrefs.penPresetId,
      activeLayer,
      activeSectionId,
      activeDirectedSetId,
      annotationReadOnly,
      addDraftAnnotation,
    ],
  );

  const addHighlightDraftAnnotation = useCallback(
    (pageNumber: number, geometry: StrokeGeometry | HighlightGeometry) => {
      if (annotationReadOnly) {
        return;
      }

      addDraftAnnotation({
        pageNumber,
        layer: activeLayer,
        type: "highlight",
        geometry:
          "points" in geometry ? simplifyStrokeGeometry(geometry) : geometry,
        color: formatPresetColor(annotationToolPrefs.highlightPresetId),
        sectionId: activeLayer === "section" ? activeSectionId : null,
        annotationSetId:
          activeLayer === "directed" ? activeDirectedSetId : null,
      });
    },
    [
      annotationToolPrefs.highlightPresetId,
      activeLayer,
      activeSectionId,
      activeDirectedSetId,
      annotationReadOnly,
      addDraftAnnotation,
    ],
  );

  const handleHighlightComplete = useCallback(
    (pageNumber: number, geometry: StrokeGeometry) => {
      addHighlightDraftAnnotation(pageNumber, geometry);
    },
    [addHighlightDraftAnnotation],
  );

  const handleHighlightRectComplete = useCallback(
    (pageNumber: number, geometry: HighlightGeometry) => {
      addHighlightDraftAnnotation(pageNumber, geometry);
    },
    [addHighlightDraftAnnotation],
  );

  const addCoverDraftAnnotation = useCallback(
    (pageNumber: number, geometry: StrokeGeometry | HighlightGeometry) => {
      if (annotationReadOnly) {
        return;
      }

      addDraftAnnotation({
        pageNumber,
        layer: activeLayer,
        type: "cover",
        geometry:
          "points" in geometry ? simplifyStrokeGeometry(geometry) : geometry,
        color: COVER_ANNOTATION_COLOR,
        sectionId: activeLayer === "section" ? activeSectionId : null,
        annotationSetId:
          activeLayer === "directed" ? activeDirectedSetId : null,
      });
    },
    [
      activeLayer,
      activeSectionId,
      activeDirectedSetId,
      annotationReadOnly,
      addDraftAnnotation,
    ],
  );

  const handleCoverComplete = useCallback(
    (pageNumber: number, geometry: StrokeGeometry) => {
      addCoverDraftAnnotation(pageNumber, geometry);
    },
    [addCoverDraftAnnotation],
  );

  const handleCoverRectComplete = useCallback(
    (pageNumber: number, geometry: HighlightGeometry) => {
      addCoverDraftAnnotation(pageNumber, geometry);
    },
    [addCoverDraftAnnotation],
  );

  const textDragBeforeRef = useRef<PdfAnnotation | null>(null);

  const openTextEditor = useCallback((session: TextAnnotationEditSession) => {
    setTextEditSession(session);
  }, []);

  const handleTextPlace = useCallback(
    (pageNumber: number, point: NormalizedPoint) => {
      if (annotationReadOnly) {
        return;
      }

      openTextEditor({
        pageNumber,
        colorPresetId: annotationToolPrefs.textPresetId,
        geometry: {
          x: point.x,
          y: point.y,
          content: "",
          fontSize: annotationToolPrefs.textFontSize,
          fontFamily: annotationToolPrefs.textFontFamily,
        },
      });
    },
    [
      annotationReadOnly,
      annotationToolPrefs.textFontFamily,
      annotationToolPrefs.textFontSize,
      annotationToolPrefs.textPresetId,
      openTextEditor,
    ],
  );

  const handleTextSelect = useCallback(
    (annotation: PdfAnnotation) => {
      if (annotation.type !== "text" || !("content" in annotation.geometry)) {
        return;
      }

      openTextEditor({
        pageNumber: annotation.pageNumber,
        geometry: annotation.geometry as TextGeometry,
        editingId: annotation.id,
        colorPresetId:
          parsePresetColor(annotation.color) ??
          annotationToolPrefs.textPresetId,
      });
    },
    [annotationToolPrefs.textPresetId, openTextEditor],
  );

  const handleTextMove = useCallback(
    (annotationId: string, point: NormalizedPoint) => {
      const current = displayAnnotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (
        !current ||
        current.type !== "text" ||
        !("content" in current.geometry)
      ) {
        return;
      }

      if (
        !textDragBeforeRef.current ||
        textDragBeforeRef.current.id !== annotationId
      ) {
        textDragBeforeRef.current = current;
      }

      const geometry: TextGeometry = {
        ...(current.geometry as TextGeometry),
        x: Math.min(1, Math.max(0, point.x)),
        y: Math.min(1, Math.max(0, point.y)),
      };
      applyLocalAnnotationUpdate(annotationId, { geometry });
    },
    [applyLocalAnnotationUpdate, displayAnnotations],
  );

  const handleTextEditCommit = useCallback(
    (session: TextAnnotationEditSession) => {
      const color = formatPresetColor(session.colorPresetId);
      setTextEditSession(null);
      persistAnnotationToolPrefs({
        textPresetId: session.colorPresetId,
        textFontSize: session.geometry.fontSize,
        textFontFamily: normalizeTextFontFamily(
          session.geometry.fontFamily ?? annotationToolPrefs.textFontFamily,
        ),
      });

      if (!session.editingId) {
        if (annotationReadOnly) {
          return;
        }

        addDraftAnnotation({
          pageNumber: session.pageNumber,
          layer: activeLayer,
          type: "text",
          geometry: session.geometry,
          color,
          sectionId: activeLayer === "section" ? activeSectionId : null,
          annotationSetId:
            activeLayer === "directed" ? activeDirectedSetId : null,
        });
        return;
      }

      const before =
        displayAnnotations.find(
          (annotation) => annotation.id === session.editingId,
        ) ?? null;
      const after = applyLocalAnnotationUpdate(session.editingId, {
        geometry: session.geometry,
        color,
      });

      if (before && after) {
        hasAnnotatedRef.current = true;
        setSessionUndoStack((current) => [
          ...current,
          { kind: "update", before, after },
        ]);
      }
    },
    [
      activeDirectedSetId,
      activeLayer,
      activeSectionId,
      addDraftAnnotation,
      annotationReadOnly,
      applyLocalAnnotationUpdate,
      displayAnnotations,
      annotationToolPrefs.textFontFamily,
      persistAnnotationToolPrefs,
    ],
  );

  const handleTextEditClone = useCallback(
    (session: TextAnnotationEditSession) => {
      if (annotationReadOnly) {
        return;
      }
      // Grava a original (com as mudanças em andamento) antes de copiar.
      handleTextEditCommit(session);

      // Um pouco para o lado; perto da margem direita, vai para a esquerda.
      const offset = 0.04;
      const x =
        session.geometry.x + offset <= 0.9
          ? session.geometry.x + offset
          : Math.max(0, session.geometry.x - offset);
      const geometry: TextGeometry = { ...session.geometry, x };
      const id = addDraftAnnotation({
        pageNumber: session.pageNumber,
        layer: activeLayer,
        type: "text",
        geometry,
        color: formatPresetColor(session.colorPresetId),
        sectionId: activeLayer === "section" ? activeSectionId : null,
        annotationSetId:
          activeLayer === "directed" ? activeDirectedSetId : null,
      });
      if (id) {
        openTextEditor({
          pageNumber: session.pageNumber,
          colorPresetId: session.colorPresetId,
          geometry,
          editingId: id,
        });
      }
    },
    [
      activeDirectedSetId,
      activeLayer,
      activeSectionId,
      addDraftAnnotation,
      annotationReadOnly,
      handleTextEditCommit,
      openTextEditor,
    ],
  );

  const handleTextEditorStylePreferenceChange = useCallback(
    (prefs: {
      textPresetId: string;
      textFontSize: number;
      textFontFamily: TextFontFamily;
    }) => {
      persistAnnotationToolPrefs(prefs);
    },
    [persistAnnotationToolPrefs],
  );

  const handleTextEditCancel = useCallback(() => {
    setTextEditSession(null);
  }, []);

  useEffect(() => {
    if (!textEditSession || !isGesturing) {
      return;
    }

    if (textEditSession.geometry.content.trim()) {
      handleTextEditCommit(textEditSession);
    } else {
      handleTextEditCancel();
    }
  }, [
    handleTextEditCancel,
    handleTextEditCommit,
    isGesturing,
    textEditSession,
  ]);

  const handleTextDragComplete = useCallback(
    (annotationId: string) => {
      const before = textDragBeforeRef.current;
      textDragBeforeRef.current = null;
      if (!before || before.id !== annotationId) {
        return;
      }

      const after = displayAnnotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (
        !after ||
        JSON.stringify(after.geometry) === JSON.stringify(before.geometry)
      ) {
        return;
      }

      hasAnnotatedRef.current = true;
      setSessionUndoStack((current) => [
        ...current,
        { kind: "update", before, after },
      ]);
    },
    [displayAnnotations],
  );

  const clearNoteUi = useCallback((annotationId: string) => {
    setExpandedNoteIds((current) => {
      if (!current.has(annotationId)) {
        return current;
      }
      const next = new Set(current);
      next.delete(annotationId);
      return next;
    });
    setNoteDisplayOffsets((current) => {
      if (!(annotationId in current)) {
        return current;
      }
      const next = { ...current };
      delete next[annotationId];
      return next;
    });
    setFocusedNoteId((current) => (current === annotationId ? null : current));
  }, []);

  const handleToggleNoteExpanded = useCallback((annotationId: string) => {
    setExpandedNoteIds((current) => {
      const next = new Set(current);
      if (next.has(annotationId)) {
        next.delete(annotationId);
      } else {
        next.add(annotationId);
      }
      return next;
    });
    setFocusedNoteId(annotationId);
  }, []);

  const handleFocusNote = useCallback((annotationId: string) => {
    setFocusedNoteId(annotationId);
  }, []);

  const handleEditNote = useCallback((annotation: PdfAnnotation) => {
    if (
      annotation.type !== "note" ||
      !("body" in annotation.geometry) ||
      "content" in annotation.geometry
    ) {
      return;
    }

    setNoteEditSession({
      pageNumber: annotation.pageNumber,
      geometry: annotation.geometry,
      editingId: annotation.id,
    });
    setFocusedNoteId(annotation.id);
  }, []);

  const handleNoteMove = useCallback(
    (
      annotationId: string,
      point: NormalizedPoint,
      options: { persist: boolean },
    ) => {
      const current = displayAnnotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (
        !current ||
        current.type !== "note" ||
        !("body" in current.geometry) ||
        "content" in current.geometry
      ) {
        return;
      }

      const geometry = current.geometry as NoteGeometry;
      if (options.persist) {
        if (
          !noteDragBeforeRef.current ||
          noteDragBeforeRef.current.id !== annotationId
        ) {
          noteDragBeforeRef.current = current;
        }
        setNoteDisplayOffsets((offsets) => {
          if (!(annotationId in offsets)) {
            return offsets;
          }
          const next = { ...offsets };
          delete next[annotationId];
          return next;
        });
        applyLocalAnnotationUpdate(annotationId, {
          geometry: {
            ...geometry,
            x: point.x,
            y: point.y,
          },
        });
        return;
      }

      setNoteDisplayOffsets((offsets) => ({
        ...offsets,
        [annotationId]: {
          dx: point.x - geometry.x,
          dy: point.y - geometry.y,
        },
      }));
    },
    [applyLocalAnnotationUpdate, displayAnnotations],
  );

  const handleNoteDragEnd = useCallback(
    (annotationId: string, persist: boolean) => {
      if (!persist) {
        noteDragBeforeRef.current = null;
        return;
      }

      const before = noteDragBeforeRef.current;
      noteDragBeforeRef.current = null;
      if (!before || before.id !== annotationId) {
        return;
      }

      const after = displayAnnotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (
        !after ||
        JSON.stringify(after.geometry) === JSON.stringify(before.geometry)
      ) {
        return;
      }

      hasAnnotatedRef.current = true;
      setSessionUndoStack((current) => [
        ...current,
        { kind: "update", before, after },
      ]);
    },
    [displayAnnotations],
  );

  const handleNotePlace = useCallback(
    (pageNumber: number, point: NormalizedPoint) => {
      if (annotationReadOnly) {
        return;
      }

      setNoteEditSession({
        pageNumber,
        geometry: { x: point.x, y: point.y, body: "" },
      });
    },
    [annotationReadOnly],
  );

  const handleNoteEditCommit = useCallback(
    (session: NoteAnnotationEditSession) => {
      setNoteEditSession(null);

      if (!session.editingId) {
        if (annotationReadOnly) {
          return;
        }

        addDraftAnnotation({
          pageNumber: session.pageNumber,
          layer: activeLayer,
          type: "note",
          geometry: session.geometry,
          color: NOTE_ANNOTATION_COLOR,
          sectionId: activeLayer === "section" ? activeSectionId : null,
          annotationSetId:
            activeLayer === "directed" ? activeDirectedSetId : null,
        });
        return;
      }

      const before =
        displayAnnotations.find(
          (annotation) => annotation.id === session.editingId,
        ) ?? null;
      const after = applyLocalAnnotationUpdate(session.editingId, {
        geometry: session.geometry,
      });

      if (before && after) {
        hasAnnotatedRef.current = true;
        setSessionUndoStack((current) => [
          ...current,
          { kind: "update", before, after },
        ]);
      }
    },
    [
      activeDirectedSetId,
      activeLayer,
      activeSectionId,
      addDraftAnnotation,
      annotationReadOnly,
      applyLocalAnnotationUpdate,
      displayAnnotations,
    ],
  );

  const handleNoteEditCancel = useCallback(() => {
    setNoteEditSession(null);
  }, []);

  const handleLaserStrokeComplete = useCallback(
    (pageNumber: number, geometry: StrokeGeometry) => {
      const id = crypto.randomUUID();
      const stroke: LaserStroke = {
        id,
        pageNumber,
        geometry,
        color: resolvePresetStroke("stroke", LASER_DEFAULT_PRESET_ID, inverted),
      };

      setLaserStrokes((current) => [...current, stroke]);

      scheduleLaserTimeout(() => {
        setLaserStrokes((current) =>
          current.map((item) =>
            item.id === id ? { ...item, fading: true } : item,
          ),
        );

        scheduleLaserTimeout(() => {
          setLaserStrokes((current) =>
            current.filter((item) => item.id !== id),
          );
        }, LASER_FADE_OUT_MS);
      }, LASER_FADE_MS);
    },
    [inverted, scheduleLaserTimeout],
  );

  const handleEraseAnnotation = useCallback(
    (annotationId: string) => {
      clearNoteUi(annotationId);
      setPendingUpdates((current) => {
        if (!(annotationId in current)) {
          return current;
        }
        const next = { ...current };
        delete next[annotationId];
        return next;
      });

      const draft = draftAnnotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (draft) {
        hasAnnotatedRef.current = true;
        setDraftAnnotations((current) =>
          current.filter((annotation) => annotation.id !== annotationId),
        );
        setSessionUndoStack((current) => [
          ...current,
          { kind: "delete", annotation: draft, wasDraft: true },
        ]);
        return;
      }

      const saved = annotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (!saved) {
        return;
      }

      hasAnnotatedRef.current = true;
      setPendingDeletionIds((current) =>
        current.includes(annotationId) ? current : [...current, annotationId],
      );
      setSessionUndoStack((current) => [
        ...current,
        { kind: "delete", annotation: saved, wasDraft: false },
      ]);
    },
    [draftAnnotations, annotations, clearNoteUi],
  );

  const handleNoteEditDelete = useCallback(() => {
    const editingId = noteEditSession?.editingId;
    if (!editingId) {
      return;
    }

    handleEraseAnnotation(editingId);
    setNoteEditSession(null);
  }, [handleEraseAnnotation, noteEditSession?.editingId]);

  const handleTextEditDelete = useCallback(() => {
    const editingId = textEditSession?.editingId;
    if (!editingId) {
      return;
    }

    handleEraseAnnotation(editingId);
    setTextEditSession(null);
  }, [handleEraseAnnotation, textEditSession?.editingId]);

  const handleUndoLast = useCallback(() => {
    setSessionUndoStack((current) => {
      if (current.length === 0) {
        return current;
      }

      const entry = current[current.length - 1];
      hasAnnotatedRef.current = true;

      if (entry.kind === "create") {
        const { annotationId } = entry;

        if (inFlightSaveDraftIdsRef.current.has(annotationId)) {
          undoneDuringSaveDraftIdsRef.current.add(annotationId);
        }

        const isDraft = draftAnnotationsRef.current.some(
          (draft) => draft.id === annotationId,
        );
        if (isDraft) {
          setDraftAnnotations((drafts) =>
            drafts.filter((draft) => draft.id !== annotationId),
          );
        } else {
          setPendingDeletionIds((pending) =>
            pending.includes(annotationId)
              ? pending
              : [...pending, annotationId],
          );
        }
      } else if (entry.kind === "delete") {
        const { annotation, wasDraft } = entry;
        if (wasDraft) {
          setDraftAnnotations((drafts) =>
            drafts.some((draft) => draft.id === annotation.id)
              ? drafts
              : [...drafts, annotation],
          );
        } else {
          setPendingDeletionIds((pending) =>
            pending.filter((id) => id !== annotation.id),
          );
        }
      } else {
        const { before } = entry;
        if (isDraftAnnotationId(before.id)) {
          setDraftAnnotations((drafts) =>
            drafts.map((draft) => (draft.id === before.id ? before : draft)),
          );
        } else {
          const server = annotations.find(
            (annotation) => annotation.id === before.id,
          );
          const matchesServer =
            server &&
            JSON.stringify(server.geometry) ===
              JSON.stringify(before.geometry) &&
            server.color === before.color;
          setPendingUpdates((current) => {
            const next = { ...current };
            if (matchesServer) {
              delete next[before.id];
            } else {
              next[before.id] = {
                geometry: before.geometry,
                color: before.color,
              };
            }
            return next;
          });
        }
      }

      return current.slice(0, -1);
    });
  }, [annotations]);

  useEffect(() => {
    if (!isAnnotating) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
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
      handleUndoLast();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAnnotating, handleUndoLast]);

  if (loading) {
    return (
      <ReaderLoadProgress progress={pdfLoadProgress} onCancel={onLoadCancel} />
    );
  }

  if (error) {
    return <p className="p-4 text-sm text-red-600">{error}</p>;
  }

  if (!pdf || numPages === 0) {
    return <p className="p-4 text-sm text-muted">PDF vazio.</p>;
  }

  const pageNumbers = Array.from({ length: numPages }, (_, index) => index + 1);
  const surfaceClass = inverted ? "bg-black" : "bg-bg";
  const slideClass = shouldAnimate
    ? slideDirection === "next"
      ? "upload-entry-slide-in-next"
      : "upload-entry-slide-in-prev"
    : "";
  const effectiveInteractionMode: AnnotationInteractionMode = isAnnotating
    ? interactionMode
    : pointerActive
      ? "laser"
      : "read";

  const pageFrameProps = {
    pdf,
    scale,
    inverted,
    colorMode,
    continuous: detectContent,
    interactionMode: effectiveInteractionMode,
    visibleLayers,
    editingFocus: annotationEditingFocus,
    penColor,
    highlightColor,
    penStrokeWidth,
    highlightStrokeWidth,
    highlightStrokeMode,
    coverStrokeWidth,
    coverDrawMode,
    laserStrokes,
    laserColor,
    laserStrokeWidth,
    readOnly:
      !userId ||
      (effectiveInteractionMode !== "eraser" &&
        effectiveInteractionMode !== "laser" &&
        annotationReadOnly),
    canEraseAnnotation,
    onStrokeComplete: handleStrokeComplete,
    onHighlightComplete: handleHighlightComplete,
    onHighlightRectComplete: handleHighlightRectComplete,
    onCoverComplete: handleCoverComplete,
    onCoverRectComplete: handleCoverRectComplete,
    onLaserStrokeComplete: handleLaserStrokeComplete,
    onEraseAnnotation: handleEraseAnnotation,
    onTextPlace: handleTextPlace,
    onTextSelect: handleTextSelect,
    onTextMove: handleTextMove,
    onTextDragComplete: handleTextDragComplete,
    textEditSession,
    onTextEditCommit: handleTextEditCommit,
    onTextEditCancel: handleTextEditCancel,
    onTextEditDelete: handleTextEditDelete,
    onTextEditClone: handleTextEditClone,
    onTextEditorStylePreferenceChange: handleTextEditorStylePreferenceChange,
    isAnnotating,
    expandedNoteIds,
    focusedNoteId,
    noteDisplayOffsets,
    noteEditSession,
    onToggleNoteExpanded: handleToggleNoteExpanded,
    onFocusNote: handleFocusNote,
    onEditNote: handleEditNote,
    onNoteMove: handleNoteMove,
    onNoteDragEnd: handleNoteDragEnd,
    onNotePlace: handleNotePlace,
    onNoteEditCommit: handleNoteEditCommit,
    onNoteEditCancel: handleNoteEditCancel,
    onNoteEditDelete: handleNoteEditDelete,
    gesturesActive: isGesturing || shortcutPickRequest != null || tocPickActive,
    navigationShortcuts: sortedNavigationShortcuts,
    onNavigationShortcutPress: goToShortcut,
    navigationShortcutsVisible,
    pulsingShortcutId,
    shortcutPulseToken,
    tocEntries: sortedTocEntries,
    showTocOverlay: tocEditorOpen || tocPanelOpen,
    onTocEntryPress: goToTocEntry,
    shortcutPickRequest,
    tocPickActive,
    onShortcutPageTap: handleShortcutPageTap,
    registerEditorFlush,
  };

  const showFullscreenControls =
    !isFullscreen || pageGestureLock || fullscreenControlsVisible;
  const controlsBarClass = isFullscreen
    ? `pdf-fullscreen-controls absolute inset-x-0 top-0 z-20 flex flex-col border-b border-border bg-surface/95 pt-[var(--safe-area-top)] shadow-md backdrop-blur-sm ${
        showFullscreenControls ? "" : "pdf-fullscreen-controls-hidden"
      }`
    : "flex shrink-0 flex-col border-b border-border";
  const rootClass = isFullscreen
    ? `fixed inset-x-0 z-50 flex flex-col ${surfaceClass}`
    : "relative flex min-h-0 flex-1 flex-col";
  const viewportPadding = isFullscreen ? "p-0" : "p-2";
  // With content detection the pages have almost no margin, so the viewer
  // takes the page color and the pages read as one continuous sheet.
  const viewerSurfaceClass = detectContent
    ? inverted
      ? "bg-black"
      : "bg-white"
    : surfaceClass;
  const viewerSurfaceStyle =
    detectContent && (colorMode === "dim" || colorMode === "sepia")
      ? { backgroundColor: PDF_COLOR_MODE_META[colorMode].paper }
      : undefined;
  const viewportInteractionProps =
    isFullscreen && !pageGestureLock
      ? {
          onPointerDown: handleFullscreenPointerDown,
          onPointerUp: handleFullscreenPointerUp,
          onPointerCancel: () => {
            tapStartRef.current = null;
          },
        }
      : {};

  const controlsRowClass =
    "flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 py-2";
  const toolbarIconButtonClass = (active = false) =>
    `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm ${
      active
        ? "border-primary bg-primary/10 text-primary"
        : "border-border text-text"
    }`;
  const annotationPanelRowClass = `${controlsRowClass} border-t border-border`;

  const showThirdPartyLayersButton =
    canLoadThirdPartyDirectedLayers &&
    !includeThirdPartyDirectedLayers &&
    Boolean(onIncludeThirdPartyDirectedLayers);

  const renderAnnotationLayerMenu = () => (
    <AnnotationLayerVisibilityDropdown
      options={layerMenuOptions}
      preserveOptionOrder={directedSetOptionsPreserveOrder}
      onToggle={toggleLayerVisibility}
      showHideAllLayers={directedSetOptions.length > 3}
      onHideAllLayers={hideAllLayers}
      onEditLayer={
        layerMenuOptions.some((option) => option.canEdit)
          ? handleLayerEdit
          : undefined
      }
      onCreateLayer={
        canEditDirectedLayer && onManageDirectedSet
          ? handleCreateLayer
          : undefined
      }
      onShowThirdPartyLayers={onIncludeThirdPartyDirectedLayers}
      showThirdPartyLayersButton={showThirdPartyLayersButton}
      isLoadingThirdPartyLayers={isLoadingThirdPartyDirectedLayers}
      activeEditValue={isAnnotating ? activeEditLayerValue : null}
      isAnnotating={isAnnotating}
      pointerActive={pointerActive}
      onTogglePointer={userId ? () => void handleTogglePointer() : undefined}
      buttonClassName={toolbarIconButtonClass(false)}
    />
  );

  const renderZoomControls = () => (
    <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
      <button
        type="button"
        onClick={() =>
          setScale((current) => Math.max(MIN_PDF_SCALE, current - 0.15))
        }
        className="rounded-lg border border-border px-2 py-1 text-sm text-text"
        aria-label="Diminuir zoom"
      >
        −
      </button>
      <span className="min-w-10 text-center text-sm text-text lg:min-w-12">
        {Math.round(displayScale * 100)}%
      </span>
      <button
        type="button"
        onClick={() =>
          setScale((current) => Math.min(MAX_PDF_SCALE, current + 0.15))
        }
        className="rounded-lg border border-border px-2 py-1 text-sm text-text"
        aria-label="Aumentar zoom"
      >
        +
      </button>
      <button
        type="button"
        onClick={() => void fitToWidth(true)}
        className="rounded-lg border border-border px-2 py-1 text-sm text-text"
        aria-label="Ajustar largura"
        title="Ajustar largura"
      >
        <span className="lg:hidden">Largura</span>
        <span className="hidden lg:inline">Ajustar largura</span>
      </button>
      <button
        type="button"
        onClick={() => void fitToPage(true)}
        className="rounded-lg border border-border px-2 py-1 text-sm text-text"
        aria-label="Ajustar página"
        title="Ajustar página"
      >
        <span className="lg:hidden">Página</span>
        <span className="hidden lg:inline">Ajustar página</span>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={detectContent}
        onClick={toggleDetectContent}
        className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm text-text"
        title="Recorta as margens em branco ao ajustar o zoom"
      >
        <span
          aria-hidden
          className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${
            detectContent ? "bg-primary" : "bg-border"
          }`}
        >
          <span
            className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
              detectContent ? "translate-x-3.5" : "translate-x-0.5"
            }`}
          />
        </span>
        <span className="whitespace-nowrap">Detectar conteúdo</span>
      </button>
    </div>
  );

  const renderAnnotationToolOptions = () => {
    if (
      interactionMode !== "pen" &&
      interactionMode !== "highlight" &&
      interactionMode !== "cover"
    ) {
      return null;
    }

    return (
      <AnnotationToolOptions
        tool={interactionMode}
        inverted={inverted}
        selectedPresetId={
          interactionMode === "pen"
            ? annotationToolPrefs.penPresetId
            : interactionMode === "highlight"
              ? annotationToolPrefs.highlightPresetId
              : annotationToolPrefs.penPresetId
        }
        strokeWidth={
          interactionMode === "pen"
            ? annotationToolPrefs.penStrokeWidth
            : interactionMode === "highlight"
              ? annotationToolPrefs.highlightStrokeWidth
              : annotationToolPrefs.coverStrokeWidth
        }
        pageRenderWidth={pageRenderWidth}
        onPresetChange={
          interactionMode === "pen"
            ? handlePenPresetChange
            : handleHighlightPresetChange
        }
        onStrokeWidthChange={
          interactionMode === "pen"
            ? handlePenStrokeWidthChange
            : interactionMode === "highlight"
              ? handleHighlightStrokeWidthChange
              : handleCoverStrokeWidthChange
        }
        highlightStrokeMode={annotationToolPrefs.highlightStrokeMode}
        onHighlightStrokeModeChange={handleHighlightStrokeModeChange}
        coverDrawMode={annotationToolPrefs.coverDrawMode}
        onCoverDrawModeChange={handleCoverDrawModeChange}
      />
    );
  };

  const annotationToolOptionsPanel = renderAnnotationToolOptions();

  const playlistBar =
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

  const renderAnnotationSaveStatus = () => {
    const statusIconClass = "flex h-8 w-8 shrink-0 items-center justify-center";

    if (saveStatus === "error") {
      return (
        <span
          className={`${statusIconClass} text-red-600`}
          aria-live="polite"
          aria-label="Erro ao salvar"
        >
          <IconAlertTriangle className="h-4 w-4" aria-hidden />
        </span>
      );
    }

    if (saveStatus === "saving" || saveStatus === "pending") {
      const isSaving = saveStatus === "saving";
      return (
        <span
          className={`${statusIconClass} text-muted`}
          aria-live="polite"
          aria-label={isSaving ? "Salvando" : "Aguardando para salvar"}
        >
          <IconLoader
            className="h-4 w-4 animate-spin"
            style={{ animationDuration: isSaving ? "0.45s" : "2.4s" }}
            aria-hidden
          />
        </span>
      );
    }

    return (
      <span
        className={`${statusIconClass} text-muted`}
        aria-live="polite"
        aria-label="Salvo"
      >
        <IconCheck className="h-4 w-4" aria-hidden />
      </span>
    );
  };

  const chromeValue = { controlsVisible: showFullscreenControls };
  const hasToolBars = metronomeOpen || tunerOpen || Boolean(inlineAudioBar);

  const moreOptionButtonClass =
    "inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-text";
  /** Opções que no celular saem da barra principal (ajustadas raramente). */
  const renderMoreOptions = () => (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={() => {
          setMobileToolbarPanel(null);
          toggleFullscreen();
        }}
        className={moreOptionButtonClass}
      >
        {isFullscreen ? (
          <IconMinimize className="h-4 w-4" />
        ) : (
          <IconMaximize className="h-4 w-4" />
        )}
        {isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
      </button>
      <button
        type="button"
        onClick={() => setMobileToolbarPanel("zoom")}
        className={moreOptionButtonClass}
      >
        <IconZoomIn className="h-4 w-4" />
        Zoom
      </button>
      <PdfColorModeDropdown
        value={colorMode}
        onChange={changeColorMode}
        buttonClassName={moreOptionButtonClass}
        showLabel
      />
      <button
        type="button"
        onClick={toggleNavigation}
        className={moreOptionButtonClass}
      >
        <IconArrowUpDown
          className={`h-4 w-4 ${navigation === "horizontal" ? "rotate-90" : ""}`}
        />
        {navigation === "horizontal"
          ? "Navegação vertical"
          : "Navegação lateral"}
      </button>
      {audioPicker?.visible ? (
        <button
          type="button"
          onClick={() => {
            setMobileToolbarPanel(null);
            audioPicker.onOpenPicker();
          }}
          className={moreOptionButtonClass}
        >
          <IconMusic className="h-4 w-4" />
          Áudios da obra
        </button>
      ) : null}
    </div>
  );

  const controlsBar = (
    <div
      ref={controlsBarRef}
      className={controlsBarClass}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {playlistBar}
      {isAnnotating ? (
        <>
          <div className={`${controlsRowClass} justify-between`}>
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void exitAnnotationMode()}
                className="flex shrink-0 items-center justify-center rounded-lg border border-border p-1 text-muted transition-colors hover:bg-surface hover:text-text"
                aria-label="Voltar"
              >
                <IconChevronLeft className="h-6 w-6" />
              </button>
              {renderAnnotationLayerMenu()}
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-center gap-x-3 gap-y-2">
              <AnnotationToolPicker
                interactionMode={interactionMode}
                onSelect={setInteractionMode}
                buttonClassName={toolbarIconButtonClass}
              />
              <span
                className="h-6 w-px shrink-0 bg-border"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={handleUndoLast}
                disabled={sessionUndoStack.length === 0}
                className={`${toolbarIconButtonClass()} disabled:opacity-50`}
                aria-label="Desfazer"
                title="Desfazer"
              >
                <IconUndo className="h-4 w-4" />
              </button>
            </div>
            {renderAnnotationSaveStatus()}
          </div>
          {annotationToolOptionsPanel && (
            <div className={annotationPanelRowClass}>
              {annotationToolOptionsPanel}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={controlsRowClass}>
            <div className="flex shrink-0 items-center justify-center gap-1.5 lg:gap-2">
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-pressed={isFullscreen}
                aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                className={`${toolbarIconButtonClass(isFullscreen)} max-sm:hidden`}
              >
                {isFullscreen ? (
                  <IconMinimize className="h-4 w-4" />
                ) : (
                  <IconMaximize className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setMobileToolbarPanel((current) =>
                    current === "zoom" ? null : "zoom",
                  )
                }
                aria-label="Opções de zoom"
                aria-expanded={mobileToolbarPanel === "zoom"}
                aria-pressed={mobileToolbarPanel === "zoom"}
                title="Zoom"
                className={`${toolbarIconButtonClass(mobileToolbarPanel === "zoom")} max-sm:hidden`}
              >
                <IconZoomIn className="h-4 w-4" />
              </button>

              <div className="max-sm:hidden">
                <PdfColorModeDropdown
                  value={colorMode}
                  onChange={changeColorMode}
                  buttonClassName={toolbarIconButtonClass(
                    colorMode !== "light",
                  )}
                />
              </div>
              <button
                type="button"
                onClick={toggleNavigation}
                aria-label={
                  navigation === "horizontal"
                    ? "Usar navegação vertical"
                    : "Usar navegação lateral"
                }
                title={
                  navigation === "horizontal"
                    ? "Navegação vertical"
                    : "Navegação lateral"
                }
                className={`${toolbarIconButtonClass()} max-sm:hidden lg:h-auto lg:w-auto lg:gap-1 lg:px-2 lg:py-2`}
              >
                <IconArrowUpDown
                  className={`h-4 w-4 ${navigation === "horizontal" ? "rotate-90" : ""}`}
                />
                <span className="hidden lg:inline">
                  {navigation === "horizontal" ? "Lateral" : "Vertical"}
                </span>
              </button>
              {audioPicker?.visible && (
                <button
                  type="button"
                  onClick={audioPicker.onOpenPicker}
                  aria-label="Áudios da obra"
                  title="Áudios da obra"
                  className={`${toolbarIconButtonClass()} max-sm:hidden`}
                >
                  <IconMusic className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setMobileToolbarPanel((current) =>
                    current === "more" || current === "zoom" ? null : "more",
                  )
                }
                aria-label="Mais opções do leitor"
                aria-expanded={
                  mobileToolbarPanel === "more" || mobileToolbarPanel === "zoom"
                }
                title="Mais opções"
                className={`${toolbarIconButtonClass(
                  mobileToolbarPanel === "more" ||
                    mobileToolbarPanel === "zoom",
                )} sm:hidden`}
              >
                <IconMoreVertical className="h-4 w-4" />
              </button>
            </div>
            <div className="flex shrink-0 items-center justify-center gap-1.5 lg:gap-2">
              <button
                type="button"
                onClick={toggleMetronome}
                aria-label={
                  metronomeOpen ? "Fechar metrônomo" : "Abrir metrônomo"
                }
                aria-pressed={metronomeOpen}
                title={metronomeOpen ? "Fechar metrônomo" : "Metrônomo"}
                className={toolbarIconButtonClass(metronomeOpen)}
              >
                <IconMetronome className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleTuner}
                aria-label={tunerOpen ? "Fechar afinador" : "Abrir afinador"}
                aria-pressed={tunerOpen}
                title={tunerOpen ? "Fechar afinador" : "Afinador"}
                className={toolbarIconButtonClass(tunerOpen)}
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
                  className={`${toolbarIconButtonClass(recorderBarVisible)} relative`}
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
              {renderAnnotationLayerMenu()}
              {canManageNavigationShortcuts && onNavigationShortcutCreate ? (
                <button
                  type="button"
                  onClick={() => setShortcutEditorOpen(true)}
                  aria-label="Atalhos de navegação"
                  title="Atalhos"
                  className={toolbarIconButtonClass(shortcutEditorOpen)}
                >
                  <IconReturn className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>
          {mobileToolbarPanel === "more" && (
            <div className={`${annotationPanelRowClass} sm:hidden`}>
              {renderMoreOptions()}
            </div>
          )}
          {mobileToolbarPanel === "zoom" && (
            <div className={annotationPanelRowClass}>
              {renderZoomControls()}
            </div>
          )}
        </>
      )}
      {recorderBarVisible && recordingContext && userId ? (
        <PdfViewerRecorderBar
          context={recordingContext}
          userId={userId}
          getCurrentPage={getCurrentRecordingPage}
        />
      ) : null}
      {controlsBarExtra}
    </div>
  );

  return (
    <div
      className={rootClass}
      style={
        isFullscreen
          ? { top: "var(--vv-offset-top)", height: "var(--app-vh)" }
          : undefined
      }
    >
      <PdfViewerChromeContext.Provider value={chromeValue}>
        {controlsBar}
      </PdfViewerChromeContext.Provider>
      {/* Na tela cheia a barra flutua por cima: as ferramentas descem junto e ficam visíveis quando ela some. */}
      <div
        className={
          isFullscreen && hasToolBars
            ? "shrink-0 transition-[padding] duration-300 ease-in-out motion-reduce:transition-none"
            : "contents"
        }
        style={
          isFullscreen && hasToolBars
            ? {
                paddingTop: showFullscreenControls
                  ? `${controlsBarHeight}px`
                  : "var(--safe-area-top)",
              }
            : undefined
        }
      >
        {metronomeOpen ? (
          <PdfViewerMetronomeBar userId={userId} onClose={closeMetronome} />
        ) : null}
        {tunerOpen ? (
          <PdfViewerTunerBar
            transposeSemitones={tunerTransposeSemitones}
            referenceA4Hz={tunerReferenceA4Hz}
            onReferenceA4Change={handleTunerReferenceA4Change}
            transposeButtonLabel={transposeButtonLabel}
            transposeCompactLabel={transposeCompactLabel}
            transposeButtonHint={transposeButtonHint}
            isTransposeActive={isTransposeActive}
            onOpenTranspose={() => setTransposeModalOpen(true)}
            microphoneBlocked={recordingSession.isMicrophoneClaimed}
          />
        ) : null}
        {inlineAudioBar}
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <PdfColorModeFilters />
        {navigation === "horizontal" ? (
          <div
            ref={viewportRef}
            className={`relative flex min-h-0 flex-1 touch-none items-start justify-center overflow-hidden ${viewportPadding} ${viewerSurfaceClass}`}
            style={viewerSurfaceStyle}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            {...viewportInteractionProps}
          >
            {detectContent ? (
              <span
                className={`pointer-events-none absolute right-3 top-2 z-10 text-[11px] tabular-nums ${
                  inverted ? "text-neutral-500" : "text-neutral-400"
                }`}
                aria-hidden
              >
                {currentPage}
              </span>
            ) : null}
            <div
              key={horizontalSlideKey}
              className={`flex w-full items-start justify-center ${slideClass}`}
            >
              <div
                ref={contentRef}
                className="shrink-0"
                style={contentTransformStyle}
              >
                <PdfPageSlot
                  pageNumber={currentPage}
                  contentCrop={contentCropForPage(
                    currentPage,
                    visibleCoversByPage.get(currentPage),
                  )}
                  shouldRender
                  locked={lockedPages.has(currentPage)}
                  annotations={
                    annotationsByPage.get(currentPage) ?? EMPTY_PAGE_ANNOTATIONS
                  }
                  {...pageFrameProps}
                />
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={scrollRef}
            className={`flex min-h-0 flex-1 flex-col items-center overflow-auto overscroll-contain ${
              isZoomed ? "touch-pan-x touch-pan-y" : "touch-pan-y"
            } ${viewportPadding} ${viewerSurfaceClass}`}
            style={viewerSurfaceStyle}
            {...viewportInteractionProps}
          >
            <div
              ref={contentRef}
              className="mx-auto w-max max-w-none space-y-2"
              style={contentTransformStyle}
            >
              {pageNumbers.map((pageNumber) => (
                <Fragment key={pageNumber}>
                  {detectContent && pageNumber > 1 ? (
                    <ContinuousPageDivider
                      pageNumber={pageNumber}
                      inverted={inverted}
                    />
                  ) : null}
                  <PdfPageSlot
                    pageNumber={pageNumber}
                    contentCrop={contentCropForPage(
                      pageNumber,
                      visibleCoversByPage.get(pageNumber),
                    )}
                    shouldRender={visiblePages.has(pageNumber)}
                    locked={lockedPages.has(pageNumber)}
                    annotations={
                      annotationsByPage.get(pageNumber) ??
                      EMPTY_PAGE_ANNOTATIONS
                    }
                    {...pageFrameProps}
                  />
                </Fragment>
              ))}
            </div>
            {playlist?.canGoNext && !isAnnotating && numPages > 0 ? (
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
            ) : null}
          </div>
        )}

        <PdfViewerPageNavBar
          pdf={pdf}
          inverted={inverted}
          currentPage={currentPage}
          numPages={numPages}
          visible={
            (isAnnotating || pageNavBarVisible) &&
            !shortcutPickRequest &&
            !tocPickActive
          }
          persistent={isAnnotating}
          showTocButton={showTocButton}
          lockedPages={lockedPages}
          onGoHome={goToFirstPage}
          onOpenToc={openTocPanel}
          onPageChange={goToPage}
          onRequestClose={closePageNavBar}
        />
      </div>
      {(shortcutPickRequest != null || tocPickActive) && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-lg border border-primary bg-primary/90 px-4 py-2 text-sm font-medium text-white shadow-md">
            {navigation === "horizontal" && (
              <>
                <button
                  type="button"
                  onClick={() => navigateHorizontal("prev")}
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
                  onClick={() => navigateHorizontal("next")}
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
              onClick={() => {
                setShortcutPickRequest(null);
                setTocPickActive(false);
              }}
              className="rounded border border-white/40 px-2 py-0.5 text-xs hover:bg-white/10"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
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
          onButtonsVisibleChange={setNavigationShortcutsVisiblePreference}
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
        semitones={tunerTransposeSemitones}
        selectedPartId={tunerTransposePartId}
        onSemitonesChange={handleTransposeSemitonesChange}
        onPartPresetChange={handleTransposePartPresetChange}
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
      {annotationExitProgress ? (
        <Modal
          open
          closable={false}
          onClose={() => {}}
          title="Salvando anotações"
        >
          <p className="text-sm text-muted">
            As alterações estão sendo gravadas. Aguarde um instante.
          </p>
          <div
            className="relative mt-4 h-2 overflow-hidden rounded-full bg-primary/20"
            role="progressbar"
            aria-label="Progresso da gravação"
            aria-valuemin={0}
            aria-valuemax={
              annotationExitProgress.total > 0
                ? annotationExitProgress.total
                : undefined
            }
            aria-valuenow={
              annotationExitProgress.total > 0
                ? annotationExitProgress.completed
                : undefined
            }
          >
            {annotationExitProgress.total > 0 ? (
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-200"
                style={{
                  width: `${
                    annotationExitProgress.completed >=
                    annotationExitProgress.total
                      ? 100
                      : Math.max(
                          8,
                          Math.round(
                            (annotationExitProgress.completed /
                              annotationExitProgress.total) *
                              100,
                          ),
                        )
                  }%`,
                }}
              />
            ) : (
              <div className="top-loading-bar-indicator absolute inset-y-0 w-1/3 bg-primary" />
            )}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
