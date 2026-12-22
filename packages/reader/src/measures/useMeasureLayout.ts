import { useCallback, useMemo } from 'react';
import { samePosition, type MeasureChange, type MeasureJump, type SystemBand } from '../render';
import type { AnnotationSaveStatus } from '../annotations';
import {
  withMeasureChange,
  withPageBoundaries,
  withSystemBars,
  type MeasureLayout,
} from './measure-layout';
import { withFrozenPage } from './merge-measure-layout';
import {
  adjustedPagesOf,
  ignoredPagesOf,
  unpackSystems,
  withProcessedPages,
  type PackedSystem,
} from './system-map';

/** A gravação falhou; `restored` é o que vale agora, quando a mudança foi desfeita. */
export type MeasureLayoutSaveFailure = {
  message: string;
  restored: MeasureLayout | null;
};

/** Os ajustes de uma partitura e como mudá-los; cada app diz onde guarda. */
export type MeasureLayoutStore = {
  layout: MeasureLayout;
  /** Precisa ser estável (useCallback). */
  update: (change: (current: MeasureLayout) => MeasureLayout) => void;
  /** Grava já o que falta; devolve a falha, se houver. Também precisa ser estável. */
  flush: () => Promise<MeasureLayoutSaveFailure | null>;
  saveStatus: AnnotationSaveStatus;
};

/** Sistemas da página com estas divisões (ou os detectados, sem elas). */
export type BandsWith = (
  page: number,
  boundaries: readonly number[] | undefined,
) => readonly SystemBand[] | undefined;

/** Divisões e compassos de cada sistema da partitura (para ler linha a linha). */
export function useMeasureLayout({ layout, update, flush, saveStatus }: MeasureLayoutStore) {
  const { systems, boundaries, bars, measures, jumps } = layout;

  /** Sistemas achados pelo processamento, por página. */
  const systemMap = useMemo(
    () =>
      new Map(Object.entries(systems).map(([page, packed]) => [Number(page), unpackSystems(packed ?? [])])),
    [systems],
  );
  const adjustedPages = useMemo(() => adjustedPagesOf(layout), [layout]);
  const ignoredPages = useMemo(() => ignoredPagesOf(layout), [layout]);
  /** Guarda (e grava já) o que o processamento achou. */
  const setProcessed = useCallback(
    (processed: ReadonlyMap<number, PackedSystem[] | null>, resetPages: ReadonlySet<number>) => {
      update((current) => withProcessedPages(current, processed, resetPages));
      return flush();
    },
    [flush, update],
  );

  const boundariesByPage = useMemo(
    () => new Map(Object.entries(boundaries).map(([page, values]) => [Number(page), values])),
    [boundaries],
  );

  /** Barras ajustadas à mão neste sistema, ou undefined (vale a detecção). */
  const manualBarsFor = useCallback(
    (page: number, index: number): number[] | undefined => bars[`${page}:${index}`],
    [bars],
  );

  const measureChangeFor = useCallback(
    (page: number, index: number, measure: number): MeasureChange | undefined =>
      measures[`${page}:${index}:${measure}`],
    [measures],
  );

  /** As mudanças; cada uma congela as páginas em que mexe (ver `withFrozenPage`). */
  const editWith = useCallback(
    (bandsWith: BandsWith) => {
      const freeze = (current: MeasureLayout, page: number) =>
        withFrozenPage(current, page, bandsWith(page, current.boundaries[page]) ?? []);
      return {
        setPageBoundaries: (page: number, values: number[] | null) =>
          update((current) => {
            if (!values) return withPageBoundaries(current, page, null);
            const bands = bandsWith(page, current.boundaries[page]) ?? [];
            return freeze(withPageBoundaries(freeze(current, page), page, values, bands), page);
          }),
        setBars: (page: number, index: number, values: number[]) =>
          update((current) => withSystemBars(freeze(current, page), page, index, values)),
        setMeasureChange: (
          page: number,
          index: number,
          measure: number,
          change: MeasureChange | null,
        ) =>
          update((current) =>
            withMeasureChange(freeze(current, page), page, index, measure, change),
          ),
        /** Põe o salto no lugar do que saía do mesmo compasso na mesma vez. */
        addJump: (jump: MeasureJump) =>
          update((current) => {
            const from = freeze(current, jump.from.pageNumber);
            const both = jump.to === 'end' ? from : freeze(from, jump.to.pageNumber);
            return {
              ...both,
              jumps: [
                ...both.jumps.filter(
                  (other) => !(samePosition(other.from, jump.from) && other.pass === jump.pass),
                ),
                jump,
              ],
            };
          }),
        removeJumps: (matches: (jump: MeasureJump) => boolean) =>
          update((current) => ({
            ...current,
            jumps: current.jumps.filter((jump) => !matches(jump)),
          })),
      };
    },
    [update],
  );

  return {
    systemMap,
    adjustedPages,
    ignoredPages,
    setProcessed,
    flush,
    saveStatus,
    boundariesByPage,
    manualBarsFor,
    measureChangeFor,
    jumps,
    editWith,
  };
}

export type MeasureLayoutController = ReturnType<typeof useMeasureLayout>;
