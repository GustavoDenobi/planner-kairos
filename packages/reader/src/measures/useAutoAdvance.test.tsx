// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PaperMeasure } from '../render';
import type { ScoreReaderController } from '../ui';
import { useAutoAdvance, type BeatSource } from './useAutoAdvance';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));
afterEach(cleanup);

/** Três linhas de dois compassos, em 2 tempos: 4 tempos por linha. */
const paper = [0, 1, 2].flatMap((index) =>
  [0, 1].map((measure) => ({ pageNumber: 1, index, measure }) as PaperMeasure),
);
const steps = paper.map((_, at) => ({ paper: at, pass: 1 }));

function setup(visible: (index: number) => boolean, leadBeats: number, order = steps) {
  let top = 0;
  const calls: string[] = [];
  let beat = () => {};
  const reader = {
    lineMode: true,
    getLineSystem: () => ({
      current: { pageNumber: 1, index: top, top: 0 },
      next: { pageNumber: 1, index: top + 1, top: 0 },
    }),
    advanceLineSystem: () => {
      top += 1;
      calls.push(`avança ${top}`);
    },
    goToLineSystem: (_: number, index: number) => {
      top = index;
      calls.push(`salta ${index}`);
    },
    lineSystemVisible: (_: number, index: number) => visible(index),
    glideLineSystem: (_: number, index: number, glide: { to: number; resume: boolean }) => {
      top = index;
      calls.push(`${glide.resume ? 'segue' : 'desliza'} ${index} ${glide.to.toFixed(2)}`);
      return true;
    },
    stopGlide: () => {},
  } as unknown as ScoreReaderController<never>;
  const metronome: BeatSource = {
    isPlaying: true,
    bpm: 60,
    beatsPerMeasure: 2,
    togglePlay: async () => {},
    stop: () => {},
    setPlaybackTempo: () => {},
    subscribeBeat: (listener) => {
      beat = listener;
      return () => {};
    },
  };
  const { result } = renderHook(() =>
    useAutoAdvance({
      reader,
      metronome,
      leadBeats,
      getPlan: () => ({ paper, steps: order, startStep: 0 }),
    }),
  );
  act(() => result.current.setEnabled(true));
  const play = (beats: number) => {
    calls.length = 0;
    for (let i = 0; i < beats; i += 1) act(() => beat());
    return [...calls];
  };
  play(2); // contagem
  return play;
}

describe('useAutoAdvance', () => {
  it('passa a linha antes do fim quando a próxima não aparece inteira', () => {
    const play = setup(() => false, 1);
    expect(play(3)).toEqual([]);
    expect(play(1)).toEqual(['avança 1']);
    expect(play(3)).toEqual([]);
  });

  it('com a próxima à vista, espera ela começar e desliza durante a linha', () => {
    const play = setup(() => true, 0);
    expect(play(4)).toEqual([]);
    expect(play(4)).toEqual(['desliza 1 0.25', 'segue 1 0.50', 'segue 1 0.75', 'segue 1 1.00']);
    expect(play(1)).toEqual(['desliza 2 0.25']);
  });

  it('ignora a antecedência e termina o deslize a tempo da linha seguinte', () => {
    const play = setup((index) => index === 1, 1);
    expect(play(4)).toEqual([]);
    expect(play(4)).toEqual(['desliza 1 0.33', 'segue 1 0.67', 'segue 1 1.00', 'avança 2']);
  });

  it('antecedência maior que a linha não faz a tela voltar', () => {
    const play = setup((index) => index === 2, 5);
    expect(play(4)).toEqual(['avança 1']);
    // A linha 1 já está no topo; a 2 está à vista e só desliza ao começar.
    expect(play(4)).toEqual([]);
    expect(play(1)).toEqual(['desliza 2 1.00']);
  });

  it('num salto para trás com o destino à vista, também desliza', () => {
    const order = [0, 1, 2, 3, 0, 1].map((at, step) => ({ paper: at, pass: step > 3 ? 2 : 1 }));
    const play = setup(() => true, 0, order);
    play(8);
    expect(play(1)).toEqual(['desliza 0 0.25']);
  });
});
