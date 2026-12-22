import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MeasureJump } from '@kairos/reader/render';

type StoredLayout = {
  /** Divisões ajustadas à mão, por página. */
  boundaries: Record<string, number[]>;
  /**
   * Barras de compasso ajustadas à mão, em "página:índice" (fração da largura,
   * sem a barra que fecha a linha). Sem ajuste, vale a detecção.
   */
  bars: Record<string, number[]>;
  /** Mudanças de tempos e andamento, em "página:sistema:compasso". */
  measures: Record<string, MeasureSettings>;
  /** Saltos (voltas, casas, D.C., Coda…): ordem de execução. */
  jumps: MeasureJump[];
};

/** O que muda num compasso; o que faltar continua como no anterior. */
/** O que muda num compasso (rest: pausa de vários compassos, só nele). */
export type MeasureSettings = { beats?: number; bpm?: number; rest?: number; pickup?: boolean };

const EMPTY: StoredLayout = { boundaries: {}, bars: {}, measures: {}, jumps: [] };

// Ainda em teste: fica no armazenamento do navegador embutido, não no banco
// nem no backup. Se o sistema limpar, perde-se só o ajuste das linhas.
const keyFor = (fileId: string) => `leitor-musical:linhas:${fileId}`;

function load(fileId: string): StoredLayout {
  try {
    const stored = JSON.parse(localStorage.getItem(keyFor(fileId)) ?? 'null') as
      | Partial<StoredLayout>
      | null;
    return {
      boundaries: stored?.boundaries ?? {},
      bars: stored?.bars ?? {},
      measures: stored?.measures ?? {},
      jumps: stored?.jumps ?? [],
    };
  } catch {
    return EMPTY;
  }
}

/** Divisões e compassos de cada sistema desta partitura (para ler linha a linha). */
export function useSystemLayout(fileId: string) {
  const [layout, setLayout] = useState<StoredLayout>(() => load(fileId));
  useEffect(() => setLayout(load(fileId)), [fileId]);

  const update = useCallback(
    (change: (current: StoredLayout) => StoredLayout) => {
      setLayout((current) => {
        const next = change(current);
        try {
          localStorage.setItem(keyFor(fileId), JSON.stringify(next));
        } catch {
          // Sem espaço: vale até fechar o app.
        }
        return next;
      });
    },
    [fileId],
  );

  const boundariesByPage = useMemo(
    () =>
      new Map(
        Object.entries(layout.boundaries).map(([page, values]) => [Number(page), values]),
      ),
    [layout.boundaries],
  );

  const setPageBoundaries = useCallback(
    (page: number, values: number[] | null) =>
      update((current) => {
        const boundaries = { ...current.boundaries };
        if (values) boundaries[page] = values;
        else delete boundaries[page];
        // Os índices dos sistemas mudam: as barras ajustadas nesta página caem.
        const samePage = ([key]: [string, unknown]) => !key.startsWith(`${page}:`);
        return {
          boundaries,
          bars: Object.fromEntries(Object.entries(current.bars).filter(samePage)),
          measures: Object.fromEntries(Object.entries(current.measures).filter(samePage)),
          jumps: current.jumps.filter(
            (jump) =>
              jump.from.pageNumber !== page && (jump.to === 'end' || jump.to.pageNumber !== page),
          ),
        };
      }),
    [update],
  );

  /** Barras ajustadas à mão neste sistema, ou undefined (vale a detecção). */
  const manualBarsFor = useCallback(
    (page: number, index: number): number[] | undefined => layout.bars[`${page}:${index}`],
    [layout.bars],
  );

  const setBars = useCallback(
    (page: number, index: number, values: number[] | null) =>
      update((current) => {
        const bars = { ...current.bars };
        if (values) bars[`${page}:${index}`] = [...values].sort((a, b) => a - b);
        else delete bars[`${page}:${index}`];
        return { ...current, bars };
      }),
    [update],
  );

  const measureSettingsFor = useCallback(
    (page: number, index: number, measure: number): MeasureSettings | undefined =>
      layout.measures[`${page}:${index}:${measure}`],
    [layout.measures],
  );

  const setMeasureSettings = useCallback(
    (page: number, index: number, measure: number, settings: MeasureSettings | null) =>
      update((current) => {
        const measures = { ...current.measures };
        const key = `${page}:${index}:${measure}`;
        if (
          settings &&
          (settings.beats !== undefined || settings.bpm !== undefined || settings.rest !== undefined ||
            settings.pickup !== undefined)
        ) {
          measures[key] = settings;
        } else {
          delete measures[key];
        }
        return { ...current, measures };
      }),
    [update],
  );

  const setJumps = useCallback(
    (change: (jumps: MeasureJump[]) => MeasureJump[]) =>
      update((current) => ({ ...current, jumps: change(current.jumps) })),
    [update],
  );

  return {
    jumps: layout.jumps,
    setJumps,
    boundariesByPage,
    setPageBoundaries,
    manualBarsFor,
    setBars,
    measureSettingsFor,
    setMeasureSettings,
  };
}
