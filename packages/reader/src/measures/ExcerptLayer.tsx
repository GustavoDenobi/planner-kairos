import type { PaperMeasure, SystemBand, SystemMeasures } from '../render';

type ExcerptLayerProps = {
  pageNumber: number;
  bands: readonly SystemBand[];
  systems: readonly SystemMeasures[] | undefined;
  /** Compassos do trecho, em ordem. */
  measures: readonly PaperMeasure[];
  dark?: boolean;
};

// Só pinta o papel, como o destaque do compasso tocando (ver MeasureLayer).
const TONE = { light: '#fdf1c7', dark: '#352a08' };

/** Marca-texto no trecho pedido (tarefa, evento), uma faixa por linha. */
export function ExcerptLayer({
  pageNumber,
  bands,
  systems,
  measures,
  dark = false,
}: ExcerptLayerProps) {
  const lines = new Map<number, { from: number; to: number }>();
  for (const { pageNumber: page, index, measure } of measures) {
    if (page !== pageNumber) continue;
    const line = lines.get(index);
    lines.set(index, { from: line?.from ?? measure, to: measure });
  }
  if (lines.size === 0) return null;
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10"
      style={{ mixBlendMode: dark ? 'lighten' : 'darken' }}
    >
      {[...lines].map(([index, { from, to }]) => {
        const band = bands[index];
        const starts = systems?.[index]?.starts;
        const left = starts?.[from];
        if (!band || !starts || left === undefined) return null;
        const right = starts[to + 1] ?? band.staffRight ?? 1;
        const top = band.staffTop - 0.01;
        return (
          <span
            key={index}
            data-excerpt-line={index}
            className="absolute rounded-sm"
            style={{
              top: `${top * 100}%`,
              height: `${(band.staffBottom - band.staffTop + 0.02) * 100}%`,
              left: `${left * 100}%`,
              width: `${Math.max(0, right - left) * 100}%`,
              backgroundColor: dark ? TONE.dark : TONE.light,
            }}
          />
        );
      })}
    </div>
  );
}
