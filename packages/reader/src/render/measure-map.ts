import type { SystemBand } from "./system-bands";

/** Item do Sumário, só no que importa para achar onde ele começa. */
export type MeasureMapTocEntry = {
  id: string;
  label: string;
  targetPageNumber: number;
  targetY: number | null;
};

/** Mudança marcada num compasso; o que faltar segue o anterior. */
export type MeasureChange = {
  beats?: number;
  bpm?: number;
  /**
   * Pausa de vários compassos impressa como um só: quantos compassos ela
   * vale. Não passa para o seguinte; cada um tem os tempos que valem ali.
   */
  rest?: number;
  /** Anacruse: é o compasso 0, e o 1 vem depois dele. */
  pickup?: boolean;
};

/** Um compasso, com o que vale nele (null: siga o metrônomo). */
export type MeasureInfo = {
  /** Número do compasso (o primeiro, numa pausa de vários). */
  number: number | null;
  /** Quantos compassos ele vale (mais de 1 numa pausa de vários). */
  span: number;
  beats: number | null;
  bpm: number | null;
  /** O que foi marcado neste compasso. */
  change?: MeasureChange;
};

/** Compassos de um sistema. */
export type SystemMeasures = {
  /** Número do primeiro compasso, ou null quando ainda não dá para contar. */
  first: number | null;
  count: number;
  /** Onde cada compasso começa, em fração da largura da página. */
  starts: number[];
  /** Itens do Sumário que começam neste sistema (a contagem recomeça). */
  tocEntries: MeasureMapTocEntry[];
  measures: MeasureInfo[];
};

export type MeasureMapInput = {
  numPages: number;
  /** Sistemas da página; undefined enquanto não foram detectados. */
  bandsFor: (page: number) => readonly SystemBand[] | undefined;
  /** Barras do sistema (ajustadas à mão ou detectadas). */
  barsFor: (page: number, index: number, band: SystemBand) => readonly number[];
  tocEntries: readonly MeasureMapTocEntry[];
  /** Mudanças marcadas por compasso (índice dentro do sistema). */
  changeFor?: (page: number, index: number, measure: number) => MeasureChange | undefined;
};

/** Sistema em que o item começa: o que contém a altura marcada, ou o primeiro. */
export function tocEntrySystemIndex(
  entry: Pick<MeasureMapTocEntry, "targetY">,
  bands: readonly SystemBand[],
): number {
  if (entry.targetY == null || bands.length === 0) return 0;
  const index = bands.findIndex((band) => entry.targetY! < band.bottom);
  return index < 0 ? bands.length - 1 : index;
}

/**
 * Numera os compassos de todos os sistemas, em ordem. Cada item do Sumário
 * recomeça do 1 no sistema em que começa. Uma página ainda sem sistemas
 * interrompe a contagem até o próximo item.
 */
export function buildMeasureMap(input: MeasureMapInput): Map<number, SystemMeasures[]> {
  const result = new Map<number, SystemMeasures[]>();
  let next: number | null = 1;
  let beats: number | null = null;
  let bpm: number | null = null;
  for (let page = 1; page <= input.numPages; page += 1) {
    const bands = input.bandsFor(page);
    if (!bands) {
      next = null;
      continue;
    }
    const starting = new Map<number, MeasureMapTocEntry[]>();
    for (const entry of input.tocEntries) {
      if (entry.targetPageNumber !== page) continue;
      const index = tocEntrySystemIndex(entry, bands);
      starting.set(index, [...(starting.get(index) ?? []), entry]);
    }
    const systems = bands.map((band, index) => {
      const tocEntries = (starting.get(index) ?? []).sort(
        (a, b) => (a.targetY ?? 0) - (b.targetY ?? 0),
      );
      if (tocEntries.length > 0) next = 1;
      const bars = input.barsFor(page, index, band);
      const count = bars.length + 1;
      const first = next;
      const measures: MeasureInfo[] = [];
      let running = first;
      for (let measure = 0; measure < count; measure += 1) {
        const change = input.changeFor?.(page, index, measure);
        if (change?.beats !== undefined) beats = change.beats;
        if (change?.bpm !== undefined) bpm = change.bpm;
        if (change?.pickup) {
          // Não entra na contagem: o compasso seguinte fica com o número dele.
          measures.push({ number: running === null ? null : running - 1, span: 1, beats, bpm, change });
          continue;
        }
        const span = Math.max(1, Math.round(change?.rest ?? 1));
        measures.push({ number: running, span, beats, bpm, change });
        if (running !== null) running += span;
      }
      const system: SystemMeasures = {
        first,
        count,
        starts: [band.staffLeft ?? 0, ...bars],
        tocEntries,
        measures,
      };
      next = running;
      return system;
    });
    result.set(page, systems);
  }
  return result;
}
