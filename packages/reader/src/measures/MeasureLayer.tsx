import type { MeasurePosition as MeasureRef, SystemBand, SystemMeasures } from '../render';

type MeasureLayerProps = {
  pageNumber: number;
  bands: readonly SystemBand[];
  systems: readonly SystemMeasures[] | undefined;
  /** Compasso tocando agora. */
  current: MeasureRef | null;
  /** Não: o compasso tocando não é pintado (o escolhido para começar, sim). */
  highlightPlaying?: boolean;
  /** Compasso escolhido para começar. */
  startAt: MeasureRef | null;
  /** Com o metrônomo parado: tocar num compasso escolhe onde começar. */
  onPickStart?: (measure: MeasureRef | null) => void;
  /** Partitura em cores escuras (papel preto). */
  dark?: boolean;
};

// O destaque só pinta o papel: "darken" fica com o mais escuro de cada canal,
// então o branco vira azul suave e notas e anotações não mudam de cor. Com o
// papel escuro, "lighten" faz o mesmo ao contrário.
const PLAYING = { light: '#e3f0fd', dark: '#0d2840' };
const CHOSEN = { light: '#c9e0fb', dark: '#17385a' };

/** Onde o toque começou, para não tratar um deslize como escolha. */
let pressAt: { x: number; y: number } | null = null;

const same = (a: MeasureRef | null, b: MeasureRef) =>
  a != null && a.pageNumber === b.pageNumber && a.index === b.index && a.measure === b.measure;

/**
 * Destaque do compasso que está tocando e escolha de onde começar, sobre a
 * página (coordenadas em fração da página, como as faixas dos sistemas).
 */
export function MeasureLayer({
  pageNumber,
  bands,
  systems,
  current,
  highlightPlaying = true,
  startAt,
  onPickStart,
  dark = false,
}: MeasureLayerProps) {
  if (!systems) return null;
  const tone = dark ? 'dark' : 'light';
  return (
    <div
      data-reader-swipe-through
      className="pointer-events-none absolute inset-0 z-10"
      style={{ mixBlendMode: dark ? 'lighten' : 'darken' }}
    >
      {systems.map((system, index) => {
        const band = bands[index];
        if (!band) return null;
        const top = band.staffTop - 0.01;
        const height = band.staffBottom - band.staffTop + 0.02;
        const right = band.staffRight ?? 1;
        return system.starts.map((left, measure) => {
          const ref = { pageNumber, index, measure };
          const end = system.starts[measure + 1] ?? right;
          const playing = highlightPlaying && same(current, ref);
          const chosen = !current && same(startAt, ref);
          const number = system.measures[measure]?.number;
          const style = {
            top: `${top * 100}%`,
            height: `${height * 100}%`,
            left: `${left * 100}%`,
            width: `${Math.max(0, end - left) * 100}%`,
          };
          if (onPickStart) {
            return (
              <button
                type="button"
                key={`${index}-${measure}`}
                className="pointer-events-auto absolute rounded-sm"
                style={{ ...style, backgroundColor: chosen ? CHOSEN[tone] : undefined }}
                onPointerDown={(event) => {
                  pressAt = { x: event.clientX, y: event.clientY };
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  // Um deslize que começou aqui passa a linha; não escolhe o compasso.
                  const moved =
                    pressAt &&
                    Math.hypot(event.clientX - pressAt.x, event.clientY - pressAt.y) > 10;
                  pressAt = null;
                  if (!moved) onPickStart(chosen ? null : ref);
                }}
                aria-pressed={chosen}
                aria-label={`Começar no compasso ${number ?? measure + 1}`}
              />
            );
          }
          if (!playing && !chosen) return null;
          return (
            <span
              key={`${index}-${measure}`}
              className="absolute rounded-sm"
              data-playing-measure={playing ? (number ?? measure + 1) : undefined}
              style={{ ...style, backgroundColor: playing ? PLAYING[tone] : CHOSEN[tone] }}
            />
          );
        });
      })}
    </div>
  );
}
