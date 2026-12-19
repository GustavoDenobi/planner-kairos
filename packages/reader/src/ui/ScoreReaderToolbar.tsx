import type { ReactNode } from "react";
import { MAX_PDF_SCALE, MIN_PDF_SCALE } from "../geometry";
import type { ScoreAnnotation } from "../format";
import type { AnnotationSaveStatus } from "../annotations";
import { AnnotationToolOptions } from "./AnnotationToolOptions";
import { AnnotationToolPicker } from "./AnnotationToolPicker";
import { PdfColorModeDropdown } from "./PdfColorModeDropdown";
import {
  IconAlertTriangle,
  IconArrowUpDown,
  IconCheck,
  IconChevronLeft,
  IconLoader,
  IconMaximize,
  IconMinimize,
  IconMoreVertical,
  IconPen,
  IconUndo,
  IconZoomIn,
} from "@kairos/ui/icons";
import type { ScoreReaderController } from "./useScoreReader";

const ROW_CLASS =
  "flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 py-2";
const PANEL_ROW_CLASS = `${ROW_CLASS} border-t border-border`;
const GROUP_CLASS =
  "flex shrink-0 items-center justify-center gap-1.5 lg:gap-2";
const ZOOM_BUTTON_CLASS =
  "rounded-lg border border-border px-2 py-1 text-sm text-text";

/** Botão quadrado da barra do leitor; use nos slots para manter o visual. */
export const readerIconButtonClass = (active = false) =>
  `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm ${
    active
      ? "border-primary bg-primary/10 text-primary"
      : "border-border text-text"
  }`;

/** Botão com texto do menu "Mais opções" (celular). */
export const readerMoreOptionClass =
  "inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-text";

export type ScoreReaderToolbarSlots = {
  /** Botões depois do modo de navegação (ex.: áudios); somem no celular. */
  viewTools?: ReactNode;
  /** As mesmas ações para o menu "Mais opções" do celular. */
  moreOptions?: ReactNode;
  /** Ferramentas do app (metrônomo, afinador, gravador…). */
  tools?: ReactNode;
  /**
   * Menu de camadas, mostrado lendo e anotando. Sem ele o leitor põe um botão
   * que entra direto na anotação.
   */
  layerMenu?: ReactNode;
  /** Botões no fim da barra. */
  toolbarEnd?: ReactNode;
};

type ReaderProps<T extends ScoreAnnotation> = {
  reader: ScoreReaderController<T>;
};

function FullscreenIcon({ active }: { active: boolean }) {
  return active ? (
    <IconMinimize className="h-4 w-4" />
  ) : (
    <IconMaximize className="h-4 w-4" />
  );
}

function ZoomControls<T extends ScoreAnnotation>({ reader }: ReaderProps<T>) {
  const { viewport, detectContent } = reader;
  return (
    <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
      <button
        type="button"
        onClick={() =>
          viewport.setScale((current) =>
            Math.max(MIN_PDF_SCALE, current - 0.15),
          )
        }
        className={ZOOM_BUTTON_CLASS}
        aria-label="Diminuir zoom"
      >
        −
      </button>
      <span className="min-w-10 text-center text-sm text-text lg:min-w-12">
        {Math.round(viewport.displayScale * 100)}%
      </span>
      <button
        type="button"
        onClick={() =>
          viewport.setScale((current) =>
            Math.min(MAX_PDF_SCALE, current + 0.15),
          )
        }
        className={ZOOM_BUTTON_CLASS}
        aria-label="Aumentar zoom"
      >
        +
      </button>
      <button
        type="button"
        onClick={() => void viewport.fitToWidth(true)}
        className={ZOOM_BUTTON_CLASS}
        aria-label="Ajustar largura"
        title="Ajustar largura"
      >
        <span className="lg:hidden">Largura</span>
        <span className="hidden lg:inline">Ajustar largura</span>
      </button>
      <button
        type="button"
        onClick={() => void viewport.fitToPage(true)}
        className={ZOOM_BUTTON_CLASS}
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
        onClick={reader.toggleDetectContent}
        className={`flex items-center gap-2 ${ZOOM_BUTTON_CLASS}`}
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
}

function ToolOptions<T extends ScoreAnnotation>({ reader }: ReaderProps<T>) {
  const { tools, editTool, inverted, viewport } = reader;
  const prefs = tools.preferences;
  const shared = {
    inverted,
    pageRenderWidth: viewport.pageRenderWidth,
    highlightStrokeMode: prefs.highlightStrokeMode,
    onHighlightStrokeModeChange: tools.setHighlightStrokeMode,
    coverDrawMode: prefs.coverDrawMode,
    onCoverDrawModeChange: tools.setCoverDrawMode,
  };
  switch (editTool) {
    case "pen":
      return (
        <AnnotationToolOptions
          {...shared}
          tool="pen"
          selectedPresetId={prefs.penPresetId}
          onPresetChange={tools.setPenPreset}
          strokeWidth={prefs.penStrokeWidth}
          onStrokeWidthChange={tools.setPenStrokeWidth}
        />
      );
    case "highlight":
      return (
        <AnnotationToolOptions
          {...shared}
          tool="highlight"
          selectedPresetId={prefs.highlightPresetId}
          onPresetChange={tools.setHighlightPreset}
          strokeWidth={prefs.highlightStrokeWidth}
          onStrokeWidthChange={tools.setHighlightStrokeWidth}
        />
      );
    case "cover":
      return (
        <AnnotationToolOptions
          {...shared}
          tool="cover"
          selectedPresetId={prefs.penPresetId}
          onPresetChange={tools.setHighlightPreset}
          strokeWidth={prefs.coverStrokeWidth}
          onStrokeWidthChange={tools.setCoverStrokeWidth}
        />
      );
    default:
      return null;
  }
}

function SaveStatus({ status }: { status: AnnotationSaveStatus }) {
  const className = "flex h-8 w-8 shrink-0 items-center justify-center";
  if (status === "error") {
    return (
      <span
        className={`${className} text-red-600`}
        aria-live="polite"
        aria-label="Erro ao salvar"
      >
        <IconAlertTriangle className="h-4 w-4" aria-hidden />
      </span>
    );
  }
  if (status === "saving" || status === "pending") {
    const isSaving = status === "saving";
    return (
      <span
        className={`${className} text-muted`}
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
      className={`${className} text-muted`}
      aria-live="polite"
      aria-label="Salvo"
    >
      <IconCheck className="h-4 w-4" aria-hidden />
    </span>
  );
}

function AnnotationBar<T extends ScoreAnnotation>({
  reader,
  layerMenu,
}: ReaderProps<T> & { layerMenu?: ReactNode }) {
  const { editTool } = reader;
  const hasOptions =
    editTool === "pen" || editTool === "highlight" || editTool === "cover";
  return (
    <>
      <div className={`${ROW_CLASS} justify-between`}>
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void reader.exitAnnotationMode()}
            className="flex shrink-0 items-center justify-center rounded-lg border border-border p-1 text-muted transition-colors hover:bg-surface hover:text-text"
            aria-label="Voltar"
          >
            <IconChevronLeft className="h-6 w-6" />
          </button>
          {layerMenu}
        </div>
        <div className="flex flex-1 flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <AnnotationToolPicker
            interactionMode={editTool}
            onSelect={reader.setEditTool}
            buttonClassName={readerIconButtonClass}
          />
          <span className="h-6 w-px shrink-0 bg-border" aria-hidden="true" />
          <button
            type="button"
            onClick={reader.undo}
            disabled={!reader.canUndo}
            className={`${readerIconButtonClass()} disabled:opacity-50`}
            aria-label="Desfazer"
            title="Desfazer"
          >
            <IconUndo className="h-4 w-4" />
          </button>
        </div>
        <SaveStatus status={reader.saveStatus} />
      </div>
      {hasOptions ? (
        <div className={PANEL_ROW_CLASS}>
          <ToolOptions reader={reader} />
        </div>
      ) : null}
    </>
  );
}

function ReadingBar<T extends ScoreAnnotation>({
  reader,
  slots,
}: ReaderProps<T> & { slots: ScoreReaderToolbarSlots }) {
  const { isFullscreen, navigation, toolbarPanel, setToolbarPanel } = reader;
  const fullscreenLabel = isFullscreen ? "Sair da tela cheia" : "Tela cheia";
  const isHorizontal = navigation === "horizontal";
  const nextNavigationLabel = isHorizontal
    ? "Navegação vertical"
    : "Navegação lateral";
  const navigationIcon = (
    <IconArrowUpDown className={`h-4 w-4 ${isHorizontal ? "rotate-90" : ""}`} />
  );
  return (
    <>
      <div className={ROW_CLASS}>
        <div className={GROUP_CLASS}>
          <button
            type="button"
            onClick={reader.toggleFullscreen}
            aria-pressed={isFullscreen}
            aria-label={fullscreenLabel}
            title={fullscreenLabel}
            className={`${readerIconButtonClass(isFullscreen)} max-sm:hidden`}
          >
            <FullscreenIcon active={isFullscreen} />
          </button>
          <button
            type="button"
            onClick={() =>
              setToolbarPanel((current) => (current === "zoom" ? null : "zoom"))
            }
            aria-label="Opções de zoom"
            aria-expanded={toolbarPanel === "zoom"}
            aria-pressed={toolbarPanel === "zoom"}
            title="Zoom"
            className={`${readerIconButtonClass(toolbarPanel === "zoom")} max-sm:hidden`}
          >
            <IconZoomIn className="h-4 w-4" />
          </button>
          <div className="max-sm:hidden">
            <PdfColorModeDropdown
              value={reader.colorMode}
              onChange={reader.setColorMode}
              buttonClassName={readerIconButtonClass(
                reader.colorMode !== "light",
              )}
            />
          </div>
          <button
            type="button"
            onClick={reader.toggleNavigation}
            aria-label={
              isHorizontal ? "Usar navegação vertical" : "Usar navegação lateral"
            }
            title={nextNavigationLabel}
            className={`${readerIconButtonClass()} max-sm:hidden lg:h-auto lg:w-auto lg:gap-1 lg:px-2 lg:py-2`}
          >
            {navigationIcon}
            <span className="hidden lg:inline">
              {isHorizontal ? "Lateral" : "Vertical"}
            </span>
          </button>
          {slots.viewTools ? (
            <div className="contents max-sm:hidden">{slots.viewTools}</div>
          ) : null}
          <button
            type="button"
            onClick={() =>
              setToolbarPanel((current) => (current ? null : "more"))
            }
            aria-label="Mais opções do leitor"
            aria-expanded={toolbarPanel !== null}
            title="Mais opções"
            className={`${readerIconButtonClass(toolbarPanel !== null)} sm:hidden`}
          >
            <IconMoreVertical className="h-4 w-4" />
          </button>
        </div>
        <div className={GROUP_CLASS}>
          {slots.tools}
          {slots.layerMenu ??
            (reader.canAnnotate ? (
              <button
                type="button"
                onClick={reader.enterAnnotationMode}
                aria-label="Anotar"
                title="Anotar"
                className={readerIconButtonClass()}
              >
                <IconPen className="h-4 w-4" />
              </button>
            ) : null)}
          {slots.toolbarEnd}
        </div>
      </div>
      {toolbarPanel === "more" ? (
        <div className={`${PANEL_ROW_CLASS} sm:hidden`}>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setToolbarPanel(null);
                reader.toggleFullscreen();
              }}
              className={readerMoreOptionClass}
            >
              <FullscreenIcon active={isFullscreen} />
              {fullscreenLabel}
            </button>
            <button
              type="button"
              onClick={() => setToolbarPanel("zoom")}
              className={readerMoreOptionClass}
            >
              <IconZoomIn className="h-4 w-4" />
              Zoom
            </button>
            <PdfColorModeDropdown
              value={reader.colorMode}
              onChange={reader.setColorMode}
              buttonClassName={readerMoreOptionClass}
              showLabel
            />
            <button
              type="button"
              onClick={reader.toggleNavigation}
              className={readerMoreOptionClass}
            >
              {navigationIcon}
              {nextNavigationLabel}
            </button>
            {slots.moreOptions}
          </div>
        </div>
      ) : null}
      {toolbarPanel === "zoom" ? (
        <div className={PANEL_ROW_CLASS}>
          <ZoomControls reader={reader} />
        </div>
      ) : null}
    </>
  );
}

/** Barra do leitor: botões de leitura ou, anotando, as ferramentas. */
export function ScoreReaderToolbar<T extends ScoreAnnotation>({
  reader,
  slots,
}: ReaderProps<T> & { slots: ScoreReaderToolbarSlots }) {
  return reader.isAnnotating ? (
    <AnnotationBar reader={reader} layerMenu={slots.layerMenu} />
  ) : (
    <ReadingBar reader={reader} slots={slots} />
  );
}
