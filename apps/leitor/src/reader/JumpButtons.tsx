import type {
  MeasureJump,
  MeasurePosition,
  SystemBand,
  SystemMeasures,
} from '@kairos/reader/render';

type Props = {
  pageNumber: number;
  bands: readonly SystemBand[];
  systems: readonly SystemMeasures[] | undefined;
  jumps: readonly MeasureJump[];
  numberOf: (position: MeasurePosition) => number | null | undefined;
  onJump: (to: MeasurePosition) => void;
  /** Destino do último salto: pulsa onde o compasso começa. */
  landing?: { to: MeasurePosition; token: number } | null;
};

/**
 * Na leitura à mão, o deslize segue o papel; onde há volta ou salto, um botão
 * no fim do compasso leva à linha do destino.
 */
export function JumpButtons({
  pageNumber,
  bands,
  systems,
  jumps,
  numberOf,
  onJump,
  landing,
}: Props) {
  if (!systems) return null;
  const here = jumps.filter((jump) => jump.from.pageNumber === pageNumber && jump.to !== 'end');
  const landingHere = landing && landing.to.pageNumber === pageNumber ? landing : null;
  const landingBand = landingHere ? bands[landingHere.to.index] : undefined;
  const landingSystem = landingHere ? systems[landingHere.to.index] : undefined;
  if (here.length === 0 && !landingHere) return null;
  // Um botão por destino em cada compasso (passadas diferentes podem ir ao mesmo lugar).
  const seen = new Set<string>();
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {landingHere && landingBand && landingSystem ? (
        // Onde o salto chegou: o mesmo pulso dos destinos dos atalhos.
        <div
          key={landingHere.token}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${(landingSystem.starts[landingHere.to.measure] ?? 0) * 100}%`,
            top: `${((landingBand.staffTop + landingBand.staffBottom) / 2) * 100}%`,
          }}
          aria-hidden
        >
          <div className="relative h-5 w-5">
            <span className="navigation-shortcut-target-pulse absolute inset-0 rounded-full border-2 border-primary" />
            <div className="navigation-shortcut-target-dot relative h-5 w-5 rounded-full border-2 border-primary bg-primary/20 shadow-sm" />
          </div>
        </div>
      ) : null}
      {here.map((jump) => {
        const to = jump.to as MeasurePosition;
        const { index, measure } = jump.from;
        const key = `${index}:${measure}>${to.pageNumber}:${to.index}:${to.measure}`;
        if (seen.has(key)) return null;
        seen.add(key);
        const band = bands[index];
        const system = systems[index];
        if (!band || !system) return null;
        const end = system.starts[measure + 1] ?? band.staffRight ?? 1;
        const passes = here
          .filter(
            (other) =>
              other.from.index === index &&
              other.from.measure === measure &&
              other.to !== 'end' &&
              other.to.pageNumber === to.pageNumber &&
              other.to.index === to.index &&
              other.to.measure === to.measure,
          )
          .map((other) => `${other.pass}ª`)
          .join(', ');
        return (
          <button
            key={key}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onJump(to);
            }}
            title={`Na ${passes} vez, vai para o compasso ${numberOf(to) ?? '?'}`}
            className="pointer-events-auto absolute inline-flex h-6 -translate-x-full -translate-y-full items-center gap-0.5 rounded-md bg-primary px-1.5 text-xs font-medium text-white shadow-sm"
            style={{ left: `${end * 100}%`, top: `${(band.staffTop - 0.004) * 100}%` }}
          >
            ↪ c. {numberOf(to) ?? '?'}
          </button>
        );
      })}
    </div>
  );
}
