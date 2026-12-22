import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type * as pdfjs from "pdfjs-dist";
import type {
  HighlightGeometry,
  NormalizedPoint,
  ScoreAnnotation,
  StrokeGeometry,
  TextFontFamily,
} from "../format";
import {
  PDF_PAGE_CANVAS_MAX_PIXELS,
  cappedCanvasPixelRatio,
  type CoverDrawMode,
  type HighlightStrokeMode,
} from "../geometry";
import {
  annotationsBoundsRect,
  cropForPage,
  FULL_PAGE_RECT,
  getBasePageLayout,
  getCachedPageRender,
  releaseCanvas,
  scalePageLayout,
  schedulePageWork,
  storeCachedPageRender,
  type PageContentRect,
  type PageLayoutSize,
} from "../render";
import {
  ANNOTATION_LAYER_Z_INDEX,
  AnnotationCoverLayer,
  AnnotationHighlightLayer,
  AnnotationInteractionLayer,
  AnnotationLaserLayer,
  AnnotationPenLayer,
  AnnotationTextLayer,
  type AnnotationInteractionMode,
  type AnnotationPredicate,
  type LaserStroke,
  type NoteAnnotationEditSession,
  type TextAnnotationEditSession,
} from "../annotations";
import { CollapsibleNoteLayer } from "./CollapsibleNoteLayer";
import { NoteAnnotationEditor } from "./NoteAnnotationEditor";
import { TextAnnotationEditor } from "./TextAnnotationEditor";
import { pdfPageFilterStyle, type PdfColorMode } from "./pdf-color-mode";

type ScorePageFrameProps<T extends ScoreAnnotation> = {
  /** Page blends into the viewer: no shadow, background matches the page. */
  continuous?: boolean;
  pdf: pdfjs.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  layoutSize: PageLayoutSize;
  inverted: boolean;
  colorMode: PdfColorMode;
  annotations: T[];
  interactionMode: AnnotationInteractionMode;
  isVisible: AnnotationPredicate<T>;
  isInEditFocus: AnnotationPredicate<T> | null;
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
  canEraseAnnotation: (annotation: T) => boolean;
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
  onTextSelect: (annotation: T) => void;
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
  onEditNote: (annotation: T) => void;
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
  registerEditorFlush: (flush: () => void) => () => void;
  /** Como mostrar o texto das notas; precisa ser estável entre renders. */
  renderNoteBody?: (body: string) => ReactNode;
};

function ScorePageFrameComponent<T extends ScoreAnnotation>({
  continuous = false,
  pdf,
  pageNumber,
  scale,
  layoutSize,
  inverted,
  colorMode,
  annotations,
  interactionMode,
  isVisible,
  isInEditFocus,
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
  registerEditorFlush,
  renderNoteBody,
}: ScorePageFrameProps<T>) {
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

    const work = schedulePageWork(pdf, pageNumber, "render", async () => {
      const page = await pdf.getPage(pageNumber);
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
      await renderTask.promise;
      if (!cancelled && canvasRef.current) {
        storeCachedPageRender(pdf, pageNumber, pixelScale, canvasRef.current);
      }
    });
    work.done.catch((error: unknown) => {
      // Trocar de página ou de zoom cancela o desenho em andamento: não é erro.
      if (!cancelled) {
        throw error;
      }
    });

    return () => {
      cancelled = true;
      work.cancel();
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, scale, layoutSize.height, layoutSize.width]);

  // Ao sair da tela, a página solta a memória na hora.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) {
        releaseCanvas(canvas);
      }
    };
  }, []);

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
        isVisible={isVisible}
        isInEditFocus={isInEditFocus}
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
          isVisible={isVisible}
          isInEditFocus={isInEditFocus}
          inverted={inverted}
          penColor={penColor}
          penStrokeWidth={penStrokeWidth}
          draftStroke={draftStroke}
          showDraft={interactionMode === "pen"}
        />
        <AnnotationTextLayer
          pageNumber={pageNumber}
          annotations={annotations}
          isVisible={isVisible}
          isInEditFocus={isInEditFocus}
          inverted={inverted}
          pageAspectRatio={pageAspectRatio}
        />
      </div>
      <AnnotationHighlightLayer
        pageNumber={pageNumber}
        annotations={annotations}
        isVisible={isVisible}
        isInEditFocus={isInEditFocus}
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
        isVisible={isVisible}
        isInEditFocus={isInEditFocus}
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
        isVisible={isVisible}
        isInEditFocus={isInEditFocus}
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
        renderNoteBody={renderNoteBody}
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
    </div>
  );
}

const ScorePageFrame = memo(
  ScorePageFrameComponent,
) as typeof ScorePageFrameComponent;

export type ScorePageProps<T extends ScoreAnnotation> = Omit<
  ScorePageFrameProps<T>,
  "layoutSize"
> & {
  shouldRender: boolean;
  locked?: boolean;
  /** Visible part of the page (normalized); null while its detection is pending. */
  contentCrop?: PageContentRect | null;
  /** Conteúdo do app por cima da página (botões de salto, marcações…). */
  overlay?: ReactNode;
  /** No lugar da página bloqueada. */
  lockedPage?: ReactNode;
};

/** Uma página da partitura: recorte, tela do PDF, anotações e editores. */
export function ScorePage<T extends ScoreAnnotation>({
  shouldRender,
  locked = false,
  pdf,
  pageNumber,
  scale,
  inverted,
  contentCrop = FULL_PAGE_RECT,
  overlay,
  lockedPage,
  ...frameProps
}: ScorePageProps<T>) {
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
      className={`relative mx-auto shrink-0 ${
        // `clip` não cria área de rolagem: o que é `sticky` na página segue a do leitor.
        cropped ? "overflow-hidden supports-[overflow:clip]:overflow-clip" : ""
      }`}
      data-page-number={pageNumber}
      data-crop-y={cropped ? effectiveCrop.y : 0}
      data-crop-height={cropped ? effectiveCrop.height : 1}
      data-crop-x={cropped ? effectiveCrop.x : 0}
      data-crop-width={cropped ? effectiveCrop.width : 1}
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
          (lockedPage ?? (
            <div
              className={`h-full w-full shadow-sm ${inverted ? "bg-neutral-900" : "bg-surface"}`}
            />
          ))
        ) : shouldRender && layoutSize && !cropPending ? (
          <>
            <ScorePageFrame
              pdf={pdf}
              pageNumber={pageNumber}
              scale={scale}
              layoutSize={layoutSize}
              inverted={inverted}
              {...frameProps}
            />
            {overlay}
          </>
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
export function ContinuousPageDivider({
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
