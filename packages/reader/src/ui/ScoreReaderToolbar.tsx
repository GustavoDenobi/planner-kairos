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
  IconLineByLine,
  IconLoader,
  IconMaximize,
  IconMinimize,
  IconPen,
  IconUndo,
  IconZoomIn,
} from "@kairos/ui/icons";
import {
  type ReaderReadingMode,
  type ScoreReaderController,
} from "./useScoreReader";

const ROW_CLASS =
  "flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 py-2";
const PANEL_ROW_CLASS = `${ROW_CLASS} border-t border-border`;
/** Linha principal: no celular em pé, tudo numa linha só (botões e espaços menores). */
const MAIN_ROW_CLASS = `${ROW_CLASS} max-sm:gap-x-1 max-sm:px-1`;
const GROUP_CLASS =
  "flex shrink-0 items-center justify-center gap-1.5 max-sm:gap-0.5 lg:gap-2";
const ZOOM_BUTTON_CLASS =
  "rounded-lg border border-border px-2 py-1 text-sm text-text";

/** Botão quadrado da barra do leitor; use nos slots para manter o visual. */
export const readerIconButtonClass = (active = false) =>
  `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm max-sm:h-8 max-sm:w-8 ${
    active
      ? "border-primary bg-primary/10 text-primary"
      : "border-border text-text"
  }`;

export type ScoreReaderToolbarSlots = {
  /** Botões depois do modo de leitura (ex.: áudios). */
  viewTools?: ReactNode;
  /** No painel de leitura, com a leitura linha a linha: abre as configurações dela. */
  readingSettings?: ReactNode;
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

const SEGMENT_GROUP_CLASS = "inline-flex shrink-0 rounded-lg bg-border/60 p-0.5";
const segmentClass = (active: boolean) =>
  `inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-sm ${
    active ? "bg-primary text-white shadow-sm" : "text-text hover:bg-border"
  }`;

const READING_MODE_META: Record<
  ReaderReadingMode,
  { label: string; short: string; icon: ReactNode }
> = {
  horizontal: {
    label: "Página a página",
    short: "Páginas",
    icon: <IconArrowUpDown className="h-4 w-4 rotate-90" />,
  },
  vertical: {
    label: "Rolagem contínua",
    short: "Contínua",
    icon: <IconArrowUpDown className="h-4 w-4" />,
  },
  lines: {
    label: "Linha a linha",
    short: "Linhas",
    icon: <IconLineByLine className="h-4 w-4" />,
  },
};

/** Botão da barra que abre o painel de modo de leitura. */
function ReadingModeButton<T extends ScoreAnnotation>({ reader }: ReaderProps<T>) {
  const open = reader.toolbarPanel === "reading";
  const meta = READING_MODE_META[reader.readingMode];
  return (
    <button
      type="button"
      onClick={() => reader.setToolbarPanel((current) => (current === "reading" ? null : "reading"))}
      aria-expanded={open}
      aria-label={`Modo de leitura: ${meta.label}`}
      title="Modo de leitura"
      className={`${readerIconButtonClass(open)} lg:h-9 lg:w-auto lg:gap-1.5 lg:px-2.5`}
    >
      {meta.icon}
      <span className="hidden lg:inline">{meta.short}</span>
    </button>
  );
}

/** Painel do modo de leitura: modo, passo da leitura linha a linha e ajuste das linhas. */
function ReadingPanel<T extends ScoreAnnotation>({
  reader,
  settings,
}: ReaderProps<T> & { settings?: ReactNode }) {
  const modes: ReaderReadingMode[] = reader.lineModeAvailable
    ? ["horizontal", "vertical", "lines"]
    : ["horizontal", "vertical"];
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
      <div className={SEGMENT_GROUP_CLASS} role="radiogroup" aria-label="Modo de leitura">
        {modes.map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={reader.readingMode === mode}
            onClick={() => reader.setReadingMode(mode)}
            className={segmentClass(reader.readingMode === mode)}
          >
            {READING_MODE_META[mode].icon}
            <span className="sm:hidden">{READING_MODE_META[mode].short}</span>
            <span className="max-sm:hidden">{READING_MODE_META[mode].label}</span>
          </button>
        ))}
      </div>
      {reader.readingMode === "lines" ? (
        <>
          {settings}
          {/* O ajuste abre pelo botão Compassos, na barra de páginas; concluir fica aqui. */}
          {reader.editingLines ? (
            <button
              type="button"
              onClick={reader.toggleEditingLines}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white"
            >
              <IconCheck className="h-4 w-4" />
              Concluir ajuste
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ReadingBar<T extends ScoreAnnotation>({
  reader,
  slots,
}: ReaderProps<T> & { slots: ScoreReaderToolbarSlots }) {
  const { isFullscreen, toolbarPanel, setToolbarPanel } = reader;
  const fullscreenLabel = isFullscreen ? "Sair da tela cheia" : "Tela cheia";
  return (
    <>
      <div className={MAIN_ROW_CLASS}>
        <div className={GROUP_CLASS}>
          <button
            type="button"
            onClick={reader.toggleFullscreen}
            aria-pressed={isFullscreen}
            aria-label={fullscreenLabel}
            title={fullscreenLabel}
            className={`${readerIconButtonClass(isFullscreen)}`}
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
            className={`${readerIconButtonClass(toolbarPanel === "zoom")}`}
          >
            <IconZoomIn className="h-4 w-4" />
          </button>
          <PdfColorModeDropdown
            value={reader.colorMode}
            onChange={reader.setColorMode}
            buttonClassName={readerIconButtonClass(reader.colorMode !== "light")}
          />
          <ReadingModeButton reader={reader} />
          {slots.viewTools}
        </div>
        <span className="h-6 w-px shrink-0 bg-border max-sm:hidden" aria-hidden />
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
      {toolbarPanel === "zoom" ? (
        <div className={PANEL_ROW_CLASS}>
          <ZoomControls reader={reader} />
        </div>
      ) : null}
      {/* Ajustando, o painel fica aberto: o "Concluir ajuste" está nele. */}
      {toolbarPanel === "reading" || reader.editingLines ? (
        <div className={PANEL_ROW_CLASS}>
          <ReadingPanel reader={reader} settings={slots.readingSettings} />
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
