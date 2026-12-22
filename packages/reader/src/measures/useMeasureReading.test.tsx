// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SystemBand } from '../render';
import type { ScoreReaderController } from '../ui';
import type { PauseBehavior } from './useAutoAdvance';
import { EMPTY_MEASURE_LAYOUT } from './measure-layout';
import { useMeasureLayout, type MeasureLayoutStore } from './useMeasureLayout';
import { useMeasureReading } from './useMeasureReading';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));
afterEach(cleanup);

/** Quatro linhas de dois compassos. */
const bands: SystemBand[] = [0, 0.25, 0.5, 0.75].map((top) => ({
  top,
  bottom: top + 0.25,
  staffTop: top,
  staffBottom: top + 0.2,
  bars: [0.5],
}));

const store: MeasureLayoutStore = {
  layout: EMPTY_MEASURE_LAYOUT,
  update: () => {},
  flush: async () => null,
  saveStatus: 'idle',
};

type SetupOptions = { open?: boolean; reader?: Partial<ScoreReaderController<never>> };

function setup(
  initial: PauseBehavior,
  visible = false,
  { open = true, reader: overrides = {} }: SetupOptions = {},
) {
  const calls: string[] = [];
  let beat: (() => void) | null = null;
  let top = 0;
  const goTo = (index: number) => {
    top = index;
    calls.push(`linha ${index}`);
  };
  const reader = {
    lineMode: true,
    lineModeOn: true,
    lineModeRequested: false,
    systemsReady: true,
    editingLines: false,
    currentPage: 1,
    numPages: 1,
    pdf: {},
    systemBandsFor: () => bands,
    systemBandsWith: () => () => bands,
    getLineSystem: () => ({
      current: { pageNumber: 1, index: top, top: 0 },
      next: { pageNumber: 1, index: top + 1, top: 0 },
    }),
    advanceLineSystem: () => goTo(top + 1),
    goToLineSystem: (_: number, index: number) => goTo(index),
    lineSystemVisible: () => visible,
    glideLineSystem: () => true,
    stopGlide: () => {},
    cancelLineMode: () => {},
    resumeLineMode: () => {},
    ...overrides,
  } as unknown as ScoreReaderController<never>;
  const navigation = { tocEntries: [], tocStore: undefined } as never;
  const { result, rerender } = renderHook(
    ({ metronomeOpen }) => {
      const layout = useMeasureLayout(store);
      const [isPlaying, setIsPlaying] = useState(false);
      const [pauseBehavior, setPauseBehavior] = useState(initial);
      const [metronome] = useState(() => ({
        bpm: 60,
        beatsPerMeasure: 1,
        togglePlay: async () => setIsPlaying((on) => !on),
        stop: () => setIsPlaying(false),
        setPlaybackTempo: () => {},
        subscribeBeat: (listener: () => void) => {
          beat = listener;
          return () => {
            beat = null;
          };
        },
      }));
      return useMeasureReading({
        reader,
        layout,
        navigation,
        metronome: { ...metronome, isPlaying },
        metronomeOpen,
        leadBeats: 0,
        onLeadBeatsChange: () => {},
        highlightPlaying: true,
        onHighlightPlayingChange: () => {},
        pauseBehavior,
        onPauseBehaviorChange: setPauseBehavior,
      });
    },
    { initialProps: { metronomeOpen: open } },
  );
  const toggle = () => act(async () => void (await result.current.togglePlay()));
  const beats = (count: number) => {
    for (let i = 0; i < count; i += 1) act(() => beat?.());
  };
  const at = () => {
    const { current } = result.current.autoAdvance;
    return current && current.index * 2 + current.measure;
  };
  return { result, rerender, calls, toggle, beats, at };
}

describe('pausar a rolagem automática', () => {
  it('voltando ao começo: a tela volta já na pausa e o play recomeça', async () => {
    const { result, calls, toggle, beats, at } = setup('return');
    await toggle();
    beats(6); // contagem + 5 compassos
    expect(at()).toBe(4);
    await toggle();
    expect(calls.at(-1)).toBe('linha 0');
    expect(result.current.startLabel).toBeNull();
    await toggle();
    expect(at()).toBe(0);
  });

  it('voltando ao começo com um compasso escolhido, volta a ele', async () => {
    const { result, calls, toggle, beats, at } = setup('return');
    act(() => result.current.pickStart?.({ pageNumber: 1, index: 1, measure: 1 }));
    await toggle();
    beats(4);
    expect(at()).toBe(5);
    await toggle();
    expect(calls.at(-1)).toBe('linha 1');
    await toggle();
    expect(at()).toBe(3);
  });

  it('ficando onde parou: a tela não sai do lugar e continua dali', async () => {
    const { result, calls, toggle, beats, at } = setup('stay', true);
    await toggle();
    beats(6);
    const before = calls.length;
    await toggle();
    expect(result.current.startAt).toMatchObject({ index: 2, measure: 0 });
    await toggle();
    expect(calls.length).toBe(before);
    expect(at()).toBe(4);
    beats(2);
    expect(at()).toBe(4 + 0);
    beats(1);
    expect(at()).toBe(5);
  });

  it('ficando onde parou: dá para voltar ao início, e o fim da peça não conta como pausa', async () => {
    const { result, toggle, beats, at } = setup('stay');
    await toggle();
    beats(4);
    await toggle();
    expect(result.current.startLabel).not.toBeNull();
    act(() => result.current.clearStart());
    await toggle();
    expect(at()).toBe(0);
    beats(9);
    expect(result.current.metronomePlaying).toBe(false);
    expect(result.current.startLabel).toBeNull();
  });

  it('ficando onde parou: fechar o metrônomo também guarda o lugar', async () => {
    const { result, rerender, toggle, beats } = setup('stay');
    await toggle();
    beats(4);
    rerender({ metronomeOpen: false });
    expect(result.current.metronomePlaying).toBe(false);
    expect(result.current.startAt).toMatchObject({ index: 1, measure: 0 });
  });
});

describe('rolagem automática ligada por padrão', () => {
  it('liga ao abrir o metrônomo e põe a leitura linha a linha', () => {
    const setReadingMode = vi.fn();
    const { result, rerender } = setup('return', false, {
      open: false,
      reader: { lineMode: false, lineModeOn: false, setReadingMode },
    });
    expect(result.current.autoAdvance.enabled).toBe(false);
    expect(setReadingMode).not.toHaveBeenCalled();
    rerender({ metronomeOpen: true });
    expect(result.current.autoAdvance.enabled).toBe(true);
    expect(setReadingMode).toHaveBeenCalledExactlyOnceWith('lines');
  });

  it('desligada pelo usuário, não volta ao reabrir o metrônomo', () => {
    const { result, rerender } = setup('return');
    act(() => result.current.toggleAutoAdvance());
    expect(result.current.autoAdvance.enabled).toBe(false);
    rerender({ metronomeOpen: false });
    rerender({ metronomeOpen: true });
    expect(result.current.autoAdvance.enabled).toBe(false);
  });

  it('sem compassos configurados, ou no meio de uma anotação, fica desligada', () => {
    const noBars = bands.map((band) => ({ ...band, bars: [] }));
    const cases: Partial<ScoreReaderController<never>>[] = [
      { systemsReady: false },
      { systemBandsFor: () => noBars },
      { isAnnotating: true },
      { editingLines: true },
    ];
    for (const reader of cases) {
      const { result } = setup('return', false, { reader });
      expect(result.current.autoAdvance.enabled).toBe(false);
    }
  });
});
