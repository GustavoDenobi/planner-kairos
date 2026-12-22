import type { MeasureChange, MeasureJump, MeasurePosition, SystemBand } from '../render';
import type { PackedSystem } from './system-map';

/** Os compassos de uma partitura: o que o processamento achou e o que foi ajustado à mão. */
export type MeasureLayout = {
  /**
   * Sistemas achados em cada página, compactados (ver `packSystems`). Página
   * sem sistema tem lista vazia; `null` é página que o usuário mandou ignorar;
   * página fora daqui ainda não foi processada.
   */
  systems: Record<string, PackedSystem[] | null>;
  /** Divisões dos sistemas, por página. */
  boundaries: Record<string, number[]>;
  /**
   * Barras de compasso, em "página:sistema" (fração da largura, sem a barra
   * que fecha a linha). Sem ajuste, vale a detecção.
   */
  bars: Record<string, number[]>;
  /** Mudanças de tempos, andamento e afins, em "página:sistema:compasso". */
  measures: Record<string, MeasureChange>;
  /** Saltos (voltas, casas, D.C., Coda…): ordem de execução. */
  jumps: MeasureJump[];
};

export const EMPTY_MEASURE_LAYOUT: MeasureLayout = {
  systems: {},
  boundaries: {},
  bars: {},
  measures: {},
  jumps: [],
};

/** Completa o que veio do armazenamento; o que faltar fica vazio. */
export function toMeasureLayout(stored: Partial<MeasureLayout> | null | undefined): MeasureLayout {
  return {
    systems: stored?.systems ?? {},
    boundaries: stored?.boundaries ?? {},
    bars: stored?.bars ?? {},
    measures: stored?.measures ?? {},
    jumps: stored?.jumps ?? [],
  };
}

/**
 * Para onde vai cada linha da página quando as divisões mudam. Mover uma
 * divisão não troca as linhas de lugar; ao dividir, os ajustes ficam na de
 * cima; ao juntar, valem os da linha com mais compassos.
 */
function movedLines(
  before: readonly number[],
  after: readonly number[],
  adjusted: ReadonlySet<number>,
  barCount: (line: number) => number,
): Map<number, number> {
  const winners = new Map<number, number>();
  for (const line of [...adjusted].sort((a, b) => a - b)) {
    const top = before[line];
    if (top === undefined) continue;
    const target =
      before.length === after.length
        ? line
        : after.findIndex((start, index) => start <= top && top < (after[index + 1] ?? start));
    if (target < 0) continue;
    const other = winners.get(target);
    if (other === undefined || barCount(line) > barCount(other)) winners.set(target, line);
  }
  return new Map([...winners].map(([target, line]) => [line, target]));
}

/**
 * Divisões da página (null: volta à detecção, e os ajustes dela caem). Barras,
 * mudanças e saltos acompanham a linha em que foram feitos; `bands` são os
 * sistemas de antes, com as barras detectadas: linha igual à detecção e sem
 * marcas fica de fora, para ser detectada de novo na altura nova.
 */
export function withPageBoundaries(
  layout: MeasureLayout,
  page: number,
  values: number[] | null,
  bands: readonly SystemBand[] = [],
): MeasureLayout {
  const boundaries = { ...layout.boundaries };
  if (values) boundaries[page] = values;
  else delete boundaries[page];

  const onPage = (key: string) => key.startsWith(`${page}:`);
  const lineOf = (key: string) => Number(key.split(':')[1]);
  const adjusted = new Set<number>();
  for (const [key, bars] of Object.entries(layout.bars)) {
    if (!onPage(key)) continue;
    const detected = bands[lineOf(key)]?.bars ?? [];
    if (bars.length !== detected.length || bars.some((bar, index) => bar !== detected[index])) {
      adjusted.add(lineOf(key));
    }
  }
  for (const key of Object.keys(layout.measures)) if (onPage(key)) adjusted.add(lineOf(key));
  for (const { from, to } of layout.jumps) {
    if (from.pageNumber === page) adjusted.add(from.index);
    if (to !== 'end' && to.pageNumber === page) adjusted.add(to.index);
  }
  const moved = values
    ? movedLines(
        layout.boundaries[page] ?? [],
        values,
        adjusted,
        (line) => layout.bars[`${page}:${line}`]?.length ?? 0,
      )
    : new Map<number, number>();

  const moveKeys = <T>(record: Record<string, T>): Record<string, T> =>
    Object.fromEntries(
      Object.entries(record).flatMap(([key, value]): [string, T][] => {
        if (!onPage(key)) return [[key, value]];
        const target = moved.get(lineOf(key));
        if (target === undefined) return [];
        const [, , ...measure] = key.split(':');
        return [[[page, target, ...measure].join(':'), value]];
      }),
    );
  const movePosition = (position: MeasurePosition): MeasurePosition | null => {
    if (position.pageNumber !== page) return position;
    const index = moved.get(position.index);
    return index === undefined ? null : { ...position, index };
  };
  return {
    systems: layout.systems,
    boundaries,
    bars: moveKeys(layout.bars),
    measures: moveKeys(layout.measures),
    jumps: layout.jumps.flatMap((jump) => {
      const from = movePosition(jump.from);
      const to = jump.to === 'end' ? jump.to : movePosition(jump.to);
      return from && to ? [{ ...jump, from, to }] : [];
    }),
  };
}

/**
 * Barras de um sistema (null: volta à detecção). Ao criar ou tirar uma barra,
 * mudanças e saltos da linha acompanham o compasso em que foram feitos.
 */
export function withSystemBars(
  layout: MeasureLayout,
  page: number,
  index: number,
  values: number[] | null,
): MeasureLayout {
  const key = `${page}:${index}`;
  const bars = { ...layout.bars };
  if (!values) {
    delete bars[key];
    return { ...layout, bars };
  }
  const after = [...values].sort((a, b) => a - b);
  const before = layout.bars[key];
  bars[key] = after;
  // Só arrastar uma barra não muda a ordem dos compassos.
  if (!before || before.length === after.length) return { ...layout, bars };

  /** O compasso de agora em que começa o antigo. */
  const startingAt = (measure: number) =>
    measure === 0 ? 0 : after.filter((bar) => bar <= (before[measure - 1] ?? 1)).length;
  /** O compasso de agora em que termina o antigo: é no fim dele que o salto acontece. */
  const endingAt = (measure: number) =>
    after.filter((bar) => bar < (before[measure] ?? Infinity)).length;
  const here = (position: MeasurePosition) =>
    position.pageNumber === page && position.index === index;

  const measures = Object.fromEntries(
    Object.entries(layout.measures).filter(([other]) => !other.startsWith(`${key}:`)),
  );
  // Dois compassos que viram um: vale o segundo, que é o que os seguintes herdam.
  for (let measure = 0; measure <= before.length; measure += 1) {
    const change = layout.measures[`${key}:${measure}`];
    if (!change) continue;
    const target = `${key}:${startingAt(measure)}`;
    measures[target] = { ...measures[target], ...change };
  }

  const jumps = layout.jumps
    // Idem para os saltos na mesma vez: fica o do fim do compasso que resultou.
    .filter(
      ({ from, pass }) =>
        !here(from) ||
        !layout.jumps.some(
          (other) =>
            here(other.from) &&
            other.pass === pass &&
            other.from.measure > from.measure &&
            endingAt(other.from.measure) === endingAt(from.measure),
        ),
    )
    .map((jump) => ({
      ...jump,
      from: here(jump.from) ? { ...jump.from, measure: endingAt(jump.from.measure) } : jump.from,
      to:
        jump.to !== 'end' && here(jump.to)
          ? { ...jump.to, measure: startingAt(jump.to.measure) }
          : jump.to,
    }));
  return { ...layout, bars, measures, jumps };
}

/** O que muda num compasso; sem nada definido, a marca sai. */
export function withMeasureChange(
  layout: MeasureLayout,
  page: number,
  index: number,
  measure: number,
  change: MeasureChange | null,
): MeasureLayout {
  const measures = { ...layout.measures };
  const key = `${page}:${index}:${measure}`;
  if (change && Object.values(change).some((value) => value !== undefined)) {
    measures[key] = change;
  } else {
    delete measures[key];
  }
  return { ...layout, measures };
}
