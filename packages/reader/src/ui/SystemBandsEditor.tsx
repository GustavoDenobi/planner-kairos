import { IconMetronome, IconReturn } from "@kairos/ui/icons";
import { createPortal } from "react-dom";
import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { FieldHelp } from "@kairos/ui/FieldHelp";
import type { MeasureChange, SystemMeasures } from "../render/measure-map";
import { boundariesFromBands, type SystemBand } from "../render/system-bands";

/** Menor altura de um sistema ao arrastar uma divisão (fração da página). */
const MIN_BAND_HEIGHT = 0.02;
/** Sistema que surge numa página sem nenhum detectado. */
const NEW_PAGE_BOUNDARIES = [0.05, 0.95];

/** Barras mais perto que isto (fração da largura) de onde se tocou: tocar remove. */
const BAR_HIT = 0.015;

const PILL_BASE =
  "pointer-events-auto inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium shadow-md";
const PILL_CLASS = `${PILL_BASE} bg-surface text-text`;

/** Controles no começo da linha: seguem a borda da tela se a página passar dela. */
const EDGE_CONTROLS_CLASS =
  "pointer-events-auto sticky flex items-center gap-1";

export type SystemBandsEditorProps = {
  /** Sistemas da página agora (ajustados ou detectados). */
  bands: readonly SystemBand[];
  /** As divisões já foram ajustadas à mão nesta página. */
  isManual: boolean;
  onChange: (boundaries: number[]) => void;
  /** Volta à detecção automática. */
  onReset: () => void;
  /** A página não tem música: tira as linhas dela. */
  onIgnorePage?: () => void;
  /** Numeração e itens do Sumário de cada sistema da página. */
  measures?: readonly SystemMeasures[];
  /** Barras do sistema (ajustadas ou detectadas), em fração da largura. */
  barsFor: (index: number) => readonly number[];
  onBarsChange: (index: number, bars: number[]) => void;
  /** Começa um item do Sumário neste sistema. Sem isto, não há o botão. */
  onAddTocEntry?: (index: number, label: string) => void;
  onRemoveTocEntry?: (id: string) => void;
  /** Marca (ou, com null, desfaz) a mudança de tempos e andamento de um compasso. */
  onMeasureChange?: (
    index: number,
    measure: number,
    change: MeasureChange | null,
  ) => void;
  /** Saltos (voltas, casas, D.C., Coda…) que saem de cada compasso. */
  jumps?: MeasureJumpsEditing;
};

/** Um salto já marcado, como aparece no painel. */
export type MeasureJumpItem = { key: string; pass: number; label: string };

export type MeasureJumpsEditing = {
  of: (index: number, measure: number) => MeasureJumpItem[];
  remove: (key: string) => void;
  /** Começa a escolha do destino de um salto que sai deste compasso. */
  startPick: (index: number, measure: number) => void;
  /** Esperando o toque no compasso de destino (em qualquer página). */
  picking: boolean;
  pick: (index: number, measure: number) => void;
};

/** Tempos por compasso que dá para escolher (os do metrônomo). */
const BEAT_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * Ajuste das linhas sobre a página: arraste as divisões, divida ou junte
 * sistemas e diga quantos compassos tem cada um. Coordenadas em fração da
 * página, como as faixas.
 */
export function SystemBandsEditor({
  bands,
  isManual,
  onChange,
  onReset,
  onIgnorePage,
  measures,
  barsFor,
  onBarsChange,
  onAddTocEntry,
  onRemoveTocEntry,
  onMeasureChange,
  jumps,
}: SystemBandsEditorProps) {
  const [openMeasure, setOpenMeasure] = useState<{
    index: number;
    measure: number;
  } | null>(null);
  const [bpmDraft, setBpmDraft] = useState("");
  const [barDrag, setBarDrag] = useState<{
    index: number;
    bar: number;
    x: number;
  } | null>(null);
  const [namingIndex, setNamingIndex] = useState<number | null>(null);
  /** Linha com o menu de opções aberto. */
  const [lineMenu, setLineMenu] = useState<number | null>(null);
  const [tocLabel, setTocLabel] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  // A página pode estar recortada: os controles ficam dentro da parte visível.
  const [visibleX, setVisibleX] = useState({ left: 0, right: 0 });
  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>("[data-page-number]");
    const x = Number.parseFloat(page?.dataset.cropX ?? "0") || 0;
    const width = Number.parseFloat(page?.dataset.cropWidth ?? "1") || 1;
    const right = Math.max(0, 1 - x - width);
    // Sem dependências: o recorte muda sem avisar; só grava quando mudou.
    setVisibleX((current) =>
      current.left === x && current.right === right
        ? current
        : { left: x, right },
    );
  });
  const [dragging, setDragging] = useState<{
    index: number;
    value: number;
  } | null>(null);
  const boundaries = boundariesFromBands(bands);
  const shown = dragging
    ? boundaries.map((value, index) =>
        index === dragging.index ? dragging.value : value,
      )
    : boundaries;

  if (boundaries.length === 0) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-start justify-center pt-4">
        <button
          type="button"
          className={PILL_CLASS}
          onClick={() => onChange(NEW_PAGE_BOUNDARIES)}
        >
          Nenhuma linha encontrada · Criar uma
        </button>
      </div>
    );
  }

  const valueAt = (clientY: number) => {
    const rect = rootRef.current?.getBoundingClientRect();
    return rect && rect.height > 0 ? (clientY - rect.top) / rect.height : 0;
  };

  const startDrag =
    (index: number) => (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging({ index, value: boundaries[index]! });
    };
  const moveDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (!dragging) return;
    const low =
      dragging.index > 0
        ? boundaries[dragging.index - 1]! + MIN_BAND_HEIGHT
        : 0;
    const high =
      dragging.index < boundaries.length - 1
        ? boundaries[dragging.index + 1]! - MIN_BAND_HEIGHT
        : 1;
    const value = Math.min(high, Math.max(low, valueAt(event.clientY)));
    setDragging({ index: dragging.index, value });
  };
  const endDrag = () => {
    if (!dragging) return;
    onChange(shown);
    setDragging(null);
  };

  const split = (index: number) => {
    const top = boundaries[index]!;
    const bottom = boundaries[index + 1]!;
    onChange([
      ...boundaries.slice(0, index + 1),
      (top + bottom) / 2,
      ...boundaries.slice(index + 1),
    ]);
  };
  const merge = (boundaryIndex: number) =>
    onChange(boundaries.filter((_, index) => index !== boundaryIndex));

  /** Toque na pauta: numa barra, abre o compasso que ela começa; longe, põe uma ali. */
  const toggleBar =
    (index: number) => (event: ReactMouseEvent<HTMLElement>) => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const x = (event.clientX - rect.left) / rect.width;
      if (jumps?.picking) {
        const starts = measures?.[index]?.starts ?? [0];
        let measure = 0;
        while (measure + 1 < starts.length && starts[measure + 1] <= x) measure += 1;
        jumps.pick(index, measure);
        return;
      }
      const bars = [...barsFor(index)];
      const near = bars.findIndex((bar) => Math.abs(bar - x) < BAR_HIT);
      // A barra só se arrasta; o compasso se edita pelo botão no meio dele
      // (a volta acontece no fim do compasso, não na barra que o abre).
      if (near >= 0) return;
      bars.push(x);
      onBarsChange(
        index,
        bars.sort((a, b) => a - b),
      );
    };

  /** Tira a barra que abre o compasso: ele se junta ao anterior. */
  const deleteMeasure = (index: number, measure: number) => {
    const bars = [...barsFor(index)];
    bars.splice(measure - 1, 1);
    onBarsChange(index, bars);
    setOpenMeasure(null);
  };

  const xAt = (clientX: number) => {
    const rect = rootRef.current?.getBoundingClientRect();
    return rect && rect.width > 0
      ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      : 0;
  };
  const startBarDrag =
    (index: number, bar: number, x: number) =>
    (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setBarDrag({ index, bar, x });
    };
  const moveBarDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (!barDrag) return;
    setBarDrag({ ...barDrag, x: xAt(event.clientX) });
  };
  const endBarDrag = () => {
    if (!barDrag) return;
    const bars = [...barsFor(barDrag.index)];
    bars[barDrag.bar] = barDrag.x;
    onBarsChange(
      barDrag.index,
      bars.sort((a, b) => a - b),
    );
    setBarDrag(null);
  };

  const openSettings = (index: number, measure: number) => {
    const current = measures?.[index]?.measures[measure];
    setBpmDraft(current?.change?.bpm != null ? String(current.change.bpm) : "");
    setOpenMeasure({ index, measure });
  };
  const changeMeasure = (patch: MeasureChange) => {
    if (!openMeasure || !onMeasureChange) return;
    const current =
      measures?.[openMeasure.index]?.measures[openMeasure.measure]?.change ??
      {};
    const next = { ...current, ...patch };
    for (const key of Object.keys(next) as (keyof MeasureChange)[]) {
      if (next[key] === undefined) delete next[key];
    }
    onMeasureChange(
      openMeasure.index,
      openMeasure.measure,
      Object.keys(next).length ? next : null,
    );
  };
  const commitBpm = () => {
    const value = Number.parseInt(bpmDraft, 10);
    changeMeasure({
      bpm:
        Number.isFinite(value) && value > 0
          ? Math.min(300, Math.max(20, value))
          : undefined,
    });
  };

  const submitTocEntry = (event: FormEvent) => {
    event.preventDefault();
    if (namingIndex === null || !onAddTocEntry) return;
    onAddTocEntry(namingIndex, tocLabel.trim() || `Item ${namingIndex + 1}`);
    setNamingIndex(null);
    setTocLabel("");
  };

  /** Encosta no começo da parte visível, depois de `offset`. */
  const edgeStyle = (offset: string) => ({
    left: offset,
    marginLeft: `calc(${visibleX.left * 100}% + ${offset})`,
  });

  // A camada deixa passar os toques; cada grupo de controles os liga de volta.
  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-20">
      {shown.slice(0, -1).map((top, index) => {
        const bottom = shown[index + 1]!;
        const band = bands[index];
        const system = measures?.[index];
        const height = bottom - top;
        // Área da pauta dentro da faixa (a faixa inteira quando não se sabe).
        const staffTop =
          band && !dragging ? (band.staffTop - top) / height : 0.15;
        const staffBottom =
          band && !dragging ? (band.staffBottom - top) / height : 0.85;
        const bars = barsFor(index);
        // As barras vão de uma divisória à outra; as posições são em relação à pauta.
        const staffHeight = Math.max(0.05, staffBottom - staffTop);
        const barStart = `${(-staffTop / staffHeight) * 100}%`;
        const barEnd = `${((1 - staffTop) / staffHeight) * 100}%`;
        const barLength = `${100 / staffHeight}%`;
        return (
          <div
            key={`band-${index}`}
            className={`absolute inset-x-0 ${index % 2 === 0 ? "bg-blue-800/10" : "bg-blue-800/5"}`}
            style={{ top: `${top * 100}%`, height: `${height * 100}%` }}
          >
            <div
              className="pointer-events-auto absolute inset-x-0 cursor-crosshair"
              style={{
                top: `${staffTop * 100}%`,
                height: `${staffHeight * 100}%`,
              }}
              onClick={toggleBar(index)}
              role="presentation"
              title="Toque para pôr uma barra; arraste as barras; toque no número do compasso para configurá-lo"
            >
              {bars.map((value, bar) => {
                const x =
                  barDrag?.index === index && barDrag.bar === bar
                    ? barDrag.x
                    : value;
                return (
                  <span key={`bar-${bar}`}>
                    <span
                      className="pointer-events-none absolute -translate-x-1/2 border-l-2 border-dashed border-primary"
                      style={{ left: `${x * 100}%`, top: barStart, height: barLength }}
                    />
                    <button
                      type="button"
                      className="absolute z-30 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full bg-primary text-white shadow-md"
                      style={{
                        left: `${x * 100}%`,
                        top: barEnd,
                        touchAction: "none",
                      }}
                      onClick={(event) => event.stopPropagation()}
                      onPointerDown={startBarDrag(index, bar, value)}
                      onPointerMove={moveBarDrag}
                      onPointerUp={endBarDrag}
                      onPointerCancel={() => setBarDrag(null)}
                      aria-label="Arrastar barra de compasso"
                      title="Arraste para mover a barra"
                    >
                      <DragArrows horizontal small />
                    </button>
                  </span>
                );
              })}
              {system
                ? system.starts.map((x, measure) => {
                    const info = system.measures[measure];
                    // O que foi marcado vira um ícone pequeno embaixo do número.
                    const jumpList = jumps?.of(index, measure) ?? [];
                    const marks = [
                      info?.change?.beats !== undefined
                        ? {
                            key: "beats",
                            icon: <span className="text-[10px] leading-3">{info.change.beats}</span>,
                            title: `${info.change.beats} tempos`,
                          }
                        : null,
                      info?.change?.bpm !== undefined
                        ? { key: "bpm", icon: <IconMetronome className="h-3 w-3" />, title: `♩ = ${info.change.bpm}` }
                        : null,
                      jumpList.length > 0
                        ? {
                            key: "jump",
                            icon: <IconReturn className="h-3 w-3" />,
                            title: jumpList.map((jump) => `${jump.pass}ª vez → ${jump.label}`).join("; "),
                          }
                        : null,
                    ].filter((mark) => mark !== null);
                    return (
                      <button
                        type="button"
                        key={`n-${measure}`}
                        className="absolute top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap rounded-md bg-[#800020] px-2 py-0.5 text-sm font-semibold leading-5 text-white shadow-md"
                        style={{
                          left: `${((x + (system.starts[measure + 1] ?? bands[index]?.staffRight ?? 1)) / 2) * 100}%`,
                        }}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (jumps?.picking) jumps.pick(index, measure);
                          else if (onMeasureChange) openSettings(index, measure);
                        }}
                        aria-label={`Configurar o compasso ${info?.number ?? measure + 1}`}
                      >
                        <span>
                          {info?.number ?? "?"}
                          {(info?.span ?? 1) > 1 && info?.number != null
                            ? `–${info.number + info.span - 1}`
                            : ""}
                        </span>
                        {marks.length ? (
                          <span
                            className="flex items-center gap-0.5 pb-0.5"
                            title={marks.map((mark) => mark.title).join(" · ")}
                          >
                            {marks.map((mark) => (
                              <span key={mark.key}>{mark.icon}</span>
                            ))}
                          </span>
                        ) : null}
                      </button>
                    );
                  })
                : null}
              {openMeasure?.index === index && system ? (
                <MeasurePanel
                  info={system.measures[openMeasure.measure]}
                  bpmDraft={bpmDraft}
                  onBpmDraft={setBpmDraft}
                  onCommitBpm={commitBpm}
                  onChange={changeMeasure}
                  onDelete={
                    openMeasure.measure > 0
                      ? () =>
                          deleteMeasure(openMeasure.index, openMeasure.measure)
                      : undefined
                  }
                  onClose={() => setOpenMeasure(null)}
                  jumps={
                    jumps
                      ? {
                          list: jumps.of(openMeasure.index, openMeasure.measure),
                          remove: jumps.remove,
                          startPick: () => {
                            jumps.startPick(openMeasure.index, openMeasure.measure);
                            setOpenMeasure(null);
                          },
                        }
                      : undefined
                  }
                />
              ) : null}
            </div>
            {/* Com o menu aberto, fica por cima dos botões das linhas de baixo. */}
            <div
              className={`absolute inset-x-0 top-0 flex -translate-y-1/2 ${lineMenu === index ? "z-50" : "z-40"}`}
            >
              <div
                className={EDGE_CONTROLS_CLASS}
                style={edgeStyle("2.25rem")}
                onClick={(event) => event.stopPropagation()}
              >
                {/* Opções da linha num menu só, ao lado do botão de arrastar: o meio fica para os compassos. */}
                <div className="relative">
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-800 text-base text-white shadow-md"
                    onClick={() =>
                      setLineMenu((open) => (open === index ? null : index))
                    }
                    aria-expanded={lineMenu === index}
                    aria-label={`Opções da linha ${index + 1}`}
                  >
                    ⋯
                  </button>
                  {lineMenu === index ? (
                    <div className="absolute left-0 top-full z-30 mt-1 flex w-max flex-col gap-1 rounded-lg bg-blue-800 p-1 shadow-xl">
                      {index > 0 ? (
                        <button
                          type="button"
                          className="h-8 rounded-md px-3 text-left text-xs text-white hover:bg-white/15"
                          onClick={() => {
                            setLineMenu(null);
                            merge(index);
                          }}
                          aria-label={`Remover a divisão acima da linha ${index + 1}`}
                        >
                          Remover divisão (juntar com a de cima)
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="h-8 rounded-md px-3 text-left text-xs text-white hover:bg-white/15"
                        onClick={() => {
                          setLineMenu(null);
                          split(index);
                        }}
                        aria-label={`Dividir o sistema ${index + 1} em dois`}
                      >
                        Dividir a linha em duas
                      </button>
                      {isManual ? (
                        <button
                          type="button"
                          className="h-8 rounded-md px-3 text-left text-xs text-white hover:bg-white/15"
                          onClick={() => {
                            setLineMenu(null);
                            onReset();
                          }}
                          title="Desfaz divisões, barras, andamentos e saltos ajustados nesta página"
                        >
                          Voltar a página ao automático
                        </button>
                      ) : null}
                      {onIgnorePage ? (
                        <button
                          type="button"
                          className="h-8 rounded-md px-3 text-left text-xs text-white hover:bg-white/15"
                          onClick={() => {
                            setLineMenu(null);
                            onIgnorePage();
                          }}
                        >
                          Ignorar esta página
                        </button>
                      ) : null}
                      {onAddTocEntry && system?.tocEntries.length === 0 ? (
                        <button
                          type="button"
                          className="h-8 rounded-md px-3 text-left text-xs text-white hover:bg-white/15"
                          onClick={() => {
                            setLineMenu(null);
                            setTocLabel("");
                            setNamingIndex(index);
                          }}
                        >
                          Começar item do Sumário aqui
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {system?.tocEntries.map((entry) => (
                  <span
                    key={entry.id}
                    className={`${PILL_BASE} gap-1 bg-primary pr-1 text-white`}
                  >
                    {entry.label}
                    {onRemoveTocEntry ? (
                      <button
                        type="button"
                        className="h-5 w-5 rounded hover:bg-white/20"
                        onClick={() => onRemoveTocEntry(entry.id)}
                        aria-label={`Tirar "${entry.label}" do Sumário`}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
                {onAddTocEntry && namingIndex === index ? (
                  <form
                    onSubmit={submitTocEntry}
                    className={`${PILL_CLASS} gap-1 px-1`}
                  >
                    <input
                      autoFocus
                      value={tocLabel}
                      onChange={(event) => setTocLabel(event.target.value)}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === "Escape") setNamingIndex(null);
                      }}
                      placeholder="Nome da lição ou música"
                      aria-label="Nome do item do Sumário"
                      className="h-6 w-40 rounded bg-bg px-1 text-xs text-text outline-none"
                    />
                    <button
                      type="submit"
                      className="h-6 rounded bg-primary px-2 text-white"
                    >
                      OK
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
      {shown.map((value, index) => {
        return (
          <div
            key={`boundary-${index}`}
            className="absolute inset-x-0 h-0"
            style={{ top: `${value * 100}%` }}
          >
            <div className="absolute inset-x-0 -top-px border-t-2 border-dashed border-blue-800/75" />
            <div className="absolute inset-x-0 top-0 z-30 flex -translate-y-1/2">
              <div className={EDGE_CONTROLS_CLASS} style={edgeStyle("0.25rem")}>
                <button
                  type="button"
                  className="flex h-7 w-7 cursor-ns-resize items-center justify-center rounded-full bg-blue-800 text-white shadow-md"
                  style={{ touchAction: "none" }}
                  onPointerDown={startDrag(index)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={() => setDragging(null)}
                  aria-label="Arrastar divisão"
                  title="Arraste para ajustar"
                >
                  <DragArrows />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

type MeasurePanelProps = {
  info: SystemMeasures["measures"][number] | undefined;
  bpmDraft: string;
  onBpmDraft: (value: string) => void;
  onCommitBpm: () => void;
  onChange: (patch: MeasureChange) => void;
  /** Exclui a barra que abre o compasso (o primeiro da linha não tem). */
  onDelete?: () => void;
  onClose: () => void;
  jumps?: {
    list: MeasureJumpItem[];
    remove: (key: string) => void;
    /** Fecha o painel e espera o toque no compasso de destino. */
    startPick: () => void;
  };
};

const chip = (active: boolean) =>
  `h-8 min-w-8 rounded-md px-2 text-xs tabular-nums ${
    active ? "bg-primary text-white" : "bg-border/60 text-text hover:bg-border"
  }`;

function PanelSection({
  title,
  help,
  children,
}: {
  title: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border py-3 first:border-t-0 first:pt-0">
      <div className="mb-2 flex items-center gap-1 text-xs font-medium text-text">
        {title}
        {help ? <FieldHelp label={title}>{help}</FieldHelp> : null}
      </div>
      {children}
    </section>
  );
}

/** Tempos, andamento, pausa longa e saltos de um compasso. */
function MeasurePanel({
  info,
  bpmDraft,
  onBpmDraft,
  onCommitBpm,
  onChange,
  onDelete,
  onClose,
  jumps,
}: MeasurePanelProps) {
  const change = info?.change;
  const span = info?.span ?? 1;
  const title =
    span > 1 && info?.number != null
      ? `Compassos ${info.number}–${info.number + span - 1}`
      : `Compasso ${info?.number ?? "?"}`;
  // Fora da página (portal) e no centro da tela: compassos da última linha ou
  // do fim de uma linha não podem abrir o painel fora da área visível.
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-3"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-full w-80 max-w-full flex-col rounded-xl bg-surface text-text shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-white"
          >
            Pronto
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto px-4 pb-3">
          <PanelSection
            title="Tempos por compasso"
            help="Sem marcar, vale o mesmo do compasso anterior."
          >
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                className={chip(change?.beats === undefined)}
                onClick={() => onChange({ beats: undefined })}
              >
                Segue ({info?.beats ?? "metrônomo"})
              </button>
              {BEAT_CHOICES.map((beats) => (
                <button
                  key={beats}
                  type="button"
                  className={chip(change?.beats === beats)}
                  onClick={() => onChange({ beats })}
                >
                  {beats}
                </button>
              ))}
            </div>
          </PanelSection>
          <PanelSection
            title="Andamento"
            help="Sem marcar, vale o mesmo do compasso anterior."
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={chip(change?.bpm === undefined)}
                onClick={() => {
                  onBpmDraft("");
                  onChange({ bpm: undefined });
                }}
              >
                Segue ({info?.bpm ?? "metrônomo"})
              </button>
              <input
                inputMode="numeric"
                value={bpmDraft}
                onChange={(event) => onBpmDraft(event.target.value.replace(/\D/g, ""))}
                onBlur={onCommitBpm}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onCommitBpm();
                }}
                placeholder="outro"
                aria-label="Andamento em BPM"
                className={`h-8 w-16 rounded-md px-2 text-xs outline-none ${
                  change?.bpm !== undefined ? "bg-primary text-white" : "bg-bg text-text"
                }`}
              />
              <span className="text-xs text-muted">BPM</span>
            </div>
          </PanelSection>
          {change?.pickup || info?.number === 1 ? (
            <PanelSection
              title="Anacruse"
              help="Compasso incompleto antes do primeiro: conta como 0, e o compasso 1 é o seguinte."
            >
              <div className="flex gap-1">
                <button
                  type="button"
                  className={chip(!change?.pickup)}
                  onClick={() => onChange({ pickup: undefined })}
                >
                  Não
                </button>
                <button
                  type="button"
                  className={chip(Boolean(change?.pickup))}
                  onClick={() => onChange({ pickup: true, rest: undefined })}
                >
                  Sim, é o compasso 0
                </button>
              </div>
            </PanelSection>
          ) : null}
          <PanelSection
            title="Pausa de vários compassos"
            help="Quando a partitura imprime vários compassos de pausa num só (com um número em cima). Cada um conta como um compasso, com os tempos acima."
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={chip(false)}
                disabled={span <= 1}
                onClick={() => onChange({ rest: span - 1 > 1 ? span - 1 : undefined })}
                aria-label="Menos compassos"
              >
                −
              </button>
              <input
                key={span}
                inputMode="numeric"
                defaultValue={span}
                aria-label="Quantos compassos a pausa vale"
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                onBlur={(event) => {
                  const value = Number.parseInt(event.currentTarget.value, 10);
                  const next = Number.isFinite(value) ? Math.min(999, Math.max(1, value)) : 1;
                  onChange({ rest: next > 1 ? next : undefined });
                }}
                className="h-8 w-12 rounded-md bg-bg text-center text-xs tabular-nums outline-none"
              />
              <button
                type="button"
                className={chip(false)}
                onClick={() => onChange({ rest: span + 1 })}
                aria-label="Mais compassos"
              >
                +
              </button>
              <span className="text-xs text-muted">{span === 1 ? "compasso (normal)" : "compassos"}</span>
            </div>
          </PanelSection>
          {jumps ? (
            <PanelSection
              title="Voltas e saltos"
              help="Ao terminar este compasso pela vez escolhida, a leitura vai para outro compasso. Serve para ritornello, casas, D.C., D.S., Coda e Fine."
            >
              <div className="flex flex-col gap-1">
                {jumps.list.map((jump) => (
                  <div
                    key={jump.key}
                    className="flex h-8 items-center gap-2 rounded-md bg-border/40 pl-2 text-xs"
                  >
                    <span className="flex-1">
                      {jump.pass}ª vez → {jump.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => jumps.remove(jump.key)}
                      aria-label="Tirar o salto"
                      className="h-8 w-8 rounded-md hover:bg-border"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={jumps.startPick}
                  className="h-8 self-start rounded-md bg-border/60 px-3 text-xs hover:bg-border"
                >
                  + Salto a partir daqui
                </button>
              </div>
            </PanelSection>
          ) : null}
        </div>
        {onDelete ? (
          <footer className="border-t border-border px-4 py-2">
            <button
              type="button"
              onClick={onDelete}
              title="Tira a barra que abre este compasso; ele se junta ao anterior"
              className="h-8 rounded-md bg-red-600 px-3 text-xs text-white hover:bg-red-700"
            >
              Excluir compasso
            </button>
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** Setas de arrastar, grandes dentro de uma alça pequena. */
function DragArrows({
  horizontal = false,
  small = false,
}: {
  horizontal?: boolean;
  small?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${small ? "h-4 w-4" : "h-5 w-5"} ${horizontal ? "" : "rotate-90"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 12h18M7 7l-5 5 5 5M17 7l5 5-5 5" />
    </svg>
  );
}
