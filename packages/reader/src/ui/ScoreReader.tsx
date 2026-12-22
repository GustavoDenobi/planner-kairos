import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ScoreAnnotation } from "../format";
import { AnnotationSavingDialog } from "./AnnotationSavingDialog";
import { PDF_COLOR_MODE_META } from "./pdf-color-mode";
import { PdfColorModeFilters } from "./PdfColorModeDropdown";
import { PdfViewerPageNavBar } from "./PdfViewerPageNavBar";
import { ReaderLoadProgress } from "./ReaderLoadProgress";
import { coveredTop } from "../viewport";
import { ContinuousPageDivider, ScorePage } from "./ScorePage";
import {
  ScoreReaderToolbar,
  type ScoreReaderToolbarSlots,
} from "./ScoreReaderToolbar";
import type { ScoreReaderController } from "./useScoreReader";

const EMPTY_LOCKED_PAGES: ReadonlySet<number> = new Set();
const EMPTY_ANNOTATIONS: never[] = [];

/** Lugares onde o app encaixa o que é dele. */
export type ScoreReaderSlots = ScoreReaderToolbarSlots & {
  /** Primeira linha da barra de controles. */
  header?: ReactNode;
  /** Faixas no fim da barra de controles (somem com ela em tela cheia). */
  controlsFooter?: ReactNode;
  /** Faixas entre a barra e a partitura; continuam à vista em tela cheia. */
  belowControls?: ReactNode;
  /** Por cima de cada página desenhada. */
  pageOverlay?: (pageNumber: number) => ReactNode;
  /**
   * Botões no topo de cada página, na rolagem vertical durante o ajuste dos
   * compassos. Ficam sobre a divisória, sem mudar a altura das páginas.
   */
  pageHeader?: (pageNumber: number) => ReactNode;
  /** No lugar das páginas bloqueadas. */
  lockedPage?: ReactNode;
  /** Depois da última página, na rolagem vertical. */
  afterPages?: ReactNode;
};

export type ScoreReaderProps<T extends ScoreAnnotation> = {
  reader: ScoreReaderController<T>;
  slots?: ScoreReaderSlots;
  /** Páginas que o usuário ainda não pode ver. */
  lockedPages?: ReadonlySet<number>;
  /** Mostra o botão do sumário. */
  onOpenToc?: () => void;
  /** Como mostrar o texto das notas (ex.: markdown); precisa ser estável. */
  renderNoteBody?: (body: string) => ReactNode;
  /** Botão de cancelar enquanto o PDF carrega. */
  onLoadCancel?: () => void;
  loadErrorMessage?: string;
  /** Painéis e janelas do app, dentro do leitor. */
  children?: ReactNode;
};

/** Leitor de partituras. O estado vem de `useScoreReader`. */
export function ScoreReader<T extends ScoreAnnotation>(
  props: ScoreReaderProps<T>,
) {
  const {
    reader,
    onLoadCancel,
    loadErrorMessage = "Não foi possível carregar a partitura.",
  } = props;
  if (reader.loading) {
    return (
      <ReaderLoadProgress
        progress={reader.loadProgress}
        onCancel={onLoadCancel}
      />
    );
  }
  if (reader.loadFailed) {
    return <p className="p-4 text-sm text-red-600">{loadErrorMessage}</p>;
  }
  if (!reader.pdf || reader.numPages === 0) {
    return <p className="p-4 text-sm text-muted">PDF vazio.</p>;
  }
  return <LoadedScoreReader {...props} />;
}

function LoadedScoreReader<T extends ScoreAnnotation>({
  reader,
  slots = {},
  lockedPages = EMPTY_LOCKED_PAGES,
  onOpenToc,
  renderNoteBody,
  children,
}: ScoreReaderProps<T>) {
  const { isFullscreen, controlsVisible, inverted, isAnnotating } = reader;

  const controlsRef = useRef<HTMLDivElement>(null);
  const [controlsHeight, setControlsHeight] = useState(0);
  useEffect(() => {
    const element = controlsRef.current;
    if (!isFullscreen || !element) {
      return;
    }
    const update = () => setControlsHeight(element.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isFullscreen]);

  const floatingTools = isFullscreen && Boolean(slots.belowControls);

  return (
    <div
      className={
        isFullscreen
          ? `fixed inset-x-0 z-50 flex flex-col ${inverted ? "bg-black" : "bg-bg"}`
          : "relative flex min-h-0 flex-1 flex-col"
      }
      style={
        isFullscreen
          ? {
              top: "var(--vv-offset-top, 0px)",
              height: "var(--app-vh, 100dvh)",
            }
          : undefined
      }
    >
      <div
        ref={controlsRef}
        data-reader-overlay
        className={
          isFullscreen
            ? `pdf-fullscreen-controls absolute inset-x-0 top-0 z-20 flex flex-col border-b border-border bg-surface/95 pt-[var(--safe-area-top)] shadow-md backdrop-blur-sm ${
                controlsVisible ? "" : "pdf-fullscreen-controls-hidden"
              }`
            : "flex shrink-0 flex-col border-b border-border"
        }
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        {slots.header}
        <ScoreReaderToolbar reader={reader} slots={slots} onOpenToc={onOpenToc} />
        {slots.controlsFooter}
      </div>
      {/* Na tela cheia a barra flutua por cima: as ferramentas descem junto e ficam visíveis quando ela some. */}
      <div
        data-reader-overlay
        data-reader-transient={
          floatingTools && controlsVisible ? Math.round(controlsHeight) : 0
        }
        className={
          floatingTools
            ? "shrink-0 transition-[padding] duration-300 ease-in-out motion-reduce:transition-none"
            : "contents"
        }
        style={
          floatingTools
            ? {
                paddingTop: controlsVisible
                  ? `${controlsHeight}px`
                  : "var(--safe-area-top)",
              }
            : undefined
        }
      >
        {slots.belowControls}
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <PdfColorModeFilters />
        <ScorePages
          reader={reader}
          slots={slots}
          lockedPages={lockedPages}
          renderNoteBody={renderNoteBody}
        />
        {reader.pdf ? (
          <PdfViewerPageNavBar
            pdf={reader.pdf}
            inverted={inverted}
            currentPage={reader.currentPage}
            numPages={reader.numPages}
            visible={
              (isAnnotating || reader.pageNavBarVisible) &&
              !reader.interactionLocked
            }
            persistent={isAnnotating}
            lockedPages={lockedPages}
            onGoHome={() => reader.viewport.goToPage(1)}
            onOpenToc={isAnnotating ? onOpenToc : undefined}
            onPageChange={reader.viewport.goToPage}
            onRequestClose={() => reader.setPageNavBarVisible(false)}
          />
        ) : null}
      </div>
      {children}
      {reader.annotationExitProgress ? (
        <AnnotationSavingDialog progress={reader.annotationExitProgress} />
      ) : null}
    </div>
  );
}

/** Mais que isso acima do topo, a tela está no meio da página: não mexe na rolagem. */
const MAX_HEADER_REVEAL_PX = 64;

function ScorePages<T extends ScoreAnnotation>({
  reader,
  slots,
  lockedPages,
  renderNoteBody,
}: {
  reader: ScoreReaderController<T>;
  slots: ScoreReaderSlots;
  lockedPages: ReadonlySet<number>;
  renderNoteBody?: (body: string) => ReactNode;
}) {
  const {
    pdf,
    viewport,
    tools,
    colorMode,
    inverted,
    detectContent,
    currentPage,
    isFullscreen,
  } = reader;
  // Linha a linha sem zoom: a rolagem livre some e o swipe anda de sistema em sistema.
  const lineStepping = reader.lineMode && !viewport.isZoomed;
  // Páginas de larguras diferentes deixam o conteúdo mais largo que a tela. Sem
  // barra para rolar de lado, centraliza o conteúdo pela rolagem horizontal.
  const centerLines = reader.lineModeOn && !viewport.isZoomed;
  const { scrollRef } = viewport;
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!centerLines || !container) {
      return;
    }
    const center = () => {
      container.scrollLeft = Math.max(0, (container.scrollWidth - container.clientWidth) / 2);
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(container);
    if (container.firstElementChild) observer.observe(container.firstElementChild);
    return () => observer.disconnect();
  }, [centerLines, scrollRef]);
  // Ao abrir o ajuste com a página encostada no topo, o botão dela ficaria
  // escondido acima: desce o conteúdo só o bastante para ele aparecer.
  const showPageHeaders = reader.editingLines && Boolean(slots.pageHeader);
  const openedAtPage = useRef(currentPage);
  useEffect(() => {
    if (!showPageHeaders) openedAtPage.current = currentPage;
  }, [currentPage, showPageHeaders]);
  useEffect(() => {
    const container = scrollRef.current;
    const header = container?.querySelector(`[data-page-header="${openedAtPage.current}"]`);
    if (!showPageHeaders || !container || !header) return;
    const top = container.getBoundingClientRect().top + coveredTop(container);
    const hidden = top + 4 - header.getBoundingClientRect().top;
    if (hidden > 0 && hidden < MAX_HEADER_REVEAL_PX) container.scrollTop -= hidden;
  }, [scrollRef, showPageHeaders]);
  if (!pdf) {
    return null;
  }

  const prefs = tools.preferences;
  const frameProps = {
    pdf,
    scale: viewport.scale,
    inverted,
    colorMode,
    continuous: detectContent,
    interactionMode: reader.interactionMode,
    isVisible: reader.isVisible,
    isInEditFocus: reader.isInEditFocus,
    penColor: tools.penColor,
    highlightColor: tools.highlightColor,
    penStrokeWidth: prefs.penStrokeWidth,
    highlightStrokeWidth: prefs.highlightStrokeWidth,
    highlightStrokeMode: prefs.highlightStrokeMode,
    coverStrokeWidth: prefs.coverStrokeWidth,
    coverDrawMode: prefs.coverDrawMode,
    laserStrokes: tools.laserStrokes,
    laserColor: tools.laserColor,
    laserStrokeWidth: tools.laserStrokeWidth,
    readOnly: reader.pageReadOnly,
    canEraseAnnotation: reader.canErase,
    onStrokeComplete: tools.completeStroke,
    onHighlightComplete: tools.completeHighlight,
    onHighlightRectComplete: tools.completeHighlight,
    onCoverComplete: tools.completeCover,
    onCoverRectComplete: tools.completeCover,
    onLaserStrokeComplete: tools.completeLaserStroke,
    onEraseAnnotation: tools.eraseAnnotation,
    onTextPlace: tools.placeText,
    onTextSelect: tools.selectText,
    onTextMove: tools.moveText,
    onTextDragComplete: tools.finishTextDrag,
    textEditSession: tools.textEditSession,
    onTextEditCommit: tools.commitText,
    onTextEditCancel: tools.cancelText,
    onTextEditDelete: tools.deleteEditingText,
    onTextEditClone: tools.cloneText,
    onTextEditorStylePreferenceChange: tools.setTextStyle,
    isAnnotating: reader.isAnnotating,
    expandedNoteIds: tools.expandedNoteIds,
    focusedNoteId: tools.focusedNoteId,
    noteDisplayOffsets: tools.noteDisplayOffsets,
    noteEditSession: tools.noteEditSession,
    onToggleNoteExpanded: tools.toggleNoteExpanded,
    onFocusNote: tools.focusNote,
    onEditNote: tools.editNote,
    onNoteMove: tools.moveNote,
    onNoteDragEnd: tools.finishNoteDrag,
    onNotePlace: tools.placeNote,
    onNoteEditCommit: tools.commitNote,
    onNoteEditCancel: tools.cancelNote,
    onNoteEditDelete: tools.deleteEditingNote,
    gesturesActive: viewport.isGesturing || reader.interactionLocked,
    registerEditorFlush: reader.registerEditorFlush,
    renderNoteBody,
    lockedPage: slots.lockedPage,
  };
  // Um texto aberto para edição não some ao rolar para longe.
  const editingPage =
    tools.textEditSession?.pageNumber ?? tools.noteEditSession?.pageNumber;
  const renderPage = (pageNumber: number, shouldRender: boolean) => (
    <ScorePage<T>
      pageNumber={pageNumber}
      contentCrop={viewport.contentCropForPage(
        pageNumber,
        reader.visibleCoversByPage.get(pageNumber),
      )}
      shouldRender={shouldRender}
      locked={lockedPages.has(pageNumber)}
      annotations={
        reader.annotationsByPage.get(pageNumber) ?? EMPTY_ANNOTATIONS
      }
      overlay={shouldRender ? slots.pageOverlay?.(pageNumber) : undefined}
      {...frameProps}
    />
  );

  // Com detecção de conteúdo as páginas quase não têm margem: o fundo pega a
  // cor do papel e elas viram uma folha contínua.
  const surfaceClass = detectContent
    ? inverted
      ? "bg-black"
      : "bg-white"
    : inverted
      ? "bg-black"
      : "bg-bg";
  const surfaceStyle =
    detectContent && (colorMode === "dim" || colorMode === "sepia")
      ? { backgroundColor: PDF_COLOR_MODE_META[colorMode].paper }
      : undefined;
  const paddingClass = isFullscreen ? "p-0" : "p-2";


  if (reader.navigation === "horizontal") {
    const { shouldAnimate, slideDirection, horizontalSlideKey } =
      viewport.transition;
    const slideClass = shouldAnimate
      ? `reader-page-slide-in-${slideDirection}`
      : "";
    return (
      <div
        ref={viewport.viewportRef}
        className={`relative flex min-h-0 flex-1 touch-none items-start justify-center overflow-hidden ${paddingClass} ${surfaceClass}`}
        style={surfaceStyle}
        {...reader.swipeHandlers}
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
            ref={viewport.contentRef}
            className="shrink-0"
            style={viewport.contentTransformStyle}
          >
            {renderPage(currentPage, true)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={viewport.scrollRef}
      className={`flex min-h-0 flex-1 flex-col ${centerLines ? "items-start" : "items-center"} overscroll-contain ${
        lineStepping
          ? "overflow-hidden touch-none"
          : reader.lineModeOn && !viewport.isZoomed
            ? "overflow-y-auto overflow-x-hidden touch-pan-y"
            : viewport.isZoomed
              ? "overflow-auto touch-pan-x touch-pan-y"
              : "overflow-auto touch-pan-y"
      } ${paddingClass} ${surfaceClass}`}
      style={centerLines ? { ...surfaceStyle, scrollbarWidth: "none" } : surfaceStyle}
      {...(reader.lineMode ? reader.swipeHandlers : {})}
    >
      <div
        ref={viewport.contentRef}
        className="mx-auto w-max max-w-none space-y-2"
        style={viewport.contentTransformStyle}
      >
        {Array.from({ length: reader.numPages }, (_, index) => index + 1).map(
          (pageNumber) => (
            <Fragment key={pageNumber}>
              {detectContent && pageNumber > 1 ? (
                <ContinuousPageDivider
                  pageNumber={pageNumber}
                  inverted={inverted}
                />
              ) : null}
              {showPageHeaders && !lockedPages.has(pageNumber) ? (
                <div className="relative z-30 m-0 h-0">
                  <div
                    data-page-header={pageNumber}
                    className={`absolute inset-x-0 flex justify-center ${
                      detectContent && pageNumber > 1 ? "bottom-1" : "top-1"
                    }`}
                  >
                    {slots.pageHeader?.(pageNumber)}
                  </div>
                </div>
              ) : null}
              {renderPage(
                pageNumber,
                viewport.visiblePages.has(pageNumber) ||
                  pageNumber === editingPage,
              )}
            </Fragment>
          ),
        )}
      </div>
      {slots.afterPages}
      {reader.lineModeOn ? (
        // Espaço para o último sistema também chegar ao topo da tela.
        <div className="h-[85%] w-full shrink-0" aria-hidden />
      ) : null}
    </div>
  );
}
