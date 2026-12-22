import { describe, expect, it } from 'vitest';
import { buildMeasureMap, type MeasureChange } from '../render/measure-map';
import {
  paperOrder,
  performanceOrder,
  type MeasureJump,
  type MeasurePosition,
} from '../render/performance-order';
import type { SystemBand } from '../render/system-bands';
import { createAdvanceSequence, tempoAt, untilLockedPage, type AdvanceBeat } from './advance-sequence';

const band: SystemBand = { top: 0, bottom: 0.5, staffTop: 0.1, staffBottom: 0.4 };
const at = (index: number, measure: number): MeasurePosition => ({ pageNumber: 1, index, measure });

/** Uma página com linhas de 2 compassos; `changes` em "sistema:compasso". */
function planFor({
  lines = 2,
  changes = {},
  jumps = [],
  startStep = 0,
}: {
  lines?: number;
  changes?: Record<string, MeasureChange>;
  jumps?: MeasureJump[];
  startStep?: number;
} = {}) {
  const paper = paperOrder(
    buildMeasureMap({
      numPages: 1,
      bandsFor: () => Array.from({ length: lines }, () => band),
      barsFor: () => [0.5],
      tocEntries: [],
      changeFor: (_page, index, measure) => changes[`${index}:${measure}`],
    }),
  );
  return { paper, steps: performanceOrder(paper, jumps, 0), startStep };
}

/** Toca até o fim e devolve os tempos depois da contagem. */
function play(
  plan: ReturnType<typeof planFor>,
  { beatsPerMeasure = 2, leadBeats = 0 }: { beatsPerMeasure?: number; leadBeats?: number } = {},
) {
  const next = createAdvanceSequence(plan);
  const beats: Extract<AdvanceBeat, { kind: 'play' }>[] = [];
  let countIn = 0;
  for (let guard = 0; guard < 500; guard += 1) {
    const beat = next({ beatsPerMeasure, leadBeats });
    if (beat.kind === 'count-in') countIn += 1;
    else if (beat.kind === 'end') return { beats, countIn };
    else beats.push(beat);
  }
  throw new Error('a sequência não terminou');
}

const papers = (plan: ReturnType<typeof planFor>, beats: { step: number }[]) =>
  beats.map((beat) => plan.steps[beat.step]!.paper);

describe('createAdvanceSequence', () => {
  it('conta um compasso e toca todos os tempos até o fim', () => {
    const plan = planFor();
    const { beats, countIn } = play(plan, { beatsPerMeasure: 3 });
    expect(countIn).toBe(3);
    expect(papers(plan, beats)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
    expect(beats.map((beat) => beat.last)).toEqual([...Array(11).fill(false), true]);
  });

  it('prepara o compasso seguinte no último tempo', () => {
    const { beats } = play(planFor());
    expect(beats.map((beat) => beat.prepareStep)).toEqual([null, 1, null, 2, null, 3, null, null]);
  });

  it('segue o ritornello e volta a mostrar a primeira linha', () => {
    const plan = planFor({ jumps: [{ from: at(1, 1), pass: 1, to: at(0, 0) }] });
    const { beats } = play(plan, { beatsPerMeasure: 1 });
    expect(papers(plan, beats)).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
  });

  it('segue as casas: a 2ª vez pula a 1ª casa', () => {
    const plan = planFor({
      jumps: [
        { from: at(0, 1), pass: 1, to: at(0, 0) },
        { from: at(0, 0), pass: 2, to: at(1, 0) },
      ],
    });
    expect(papers(plan, play(plan, { beatsPerMeasure: 1 }).beats)).toEqual([0, 1, 0, 2, 3]);
  });

  it('para no Fine', () => {
    const plan = planFor({ jumps: [{ from: at(0, 1), pass: 1, to: 'end' }] });
    const { beats } = play(plan, { beatsPerMeasure: 1 });
    expect(papers(plan, beats)).toEqual([0, 1]);
    expect(beats.at(-1)!.last).toBe(true);
  });

  it('a anacruse dura só os tempos marcados nela', () => {
    const plan = planFor({ changes: { '0:0': { pickup: true, beats: 1 }, '0:1': { beats: 3 } } });
    expect(papers(plan, play(plan).beats)).toEqual([0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  });

  it('a pausa de vários compassos dura todos eles', () => {
    const plan = planFor({ changes: { '0:1': { rest: 4 } } });
    const played = papers(plan, play(plan).beats);
    expect(played.filter((paper) => paper === 1)).toHaveLength(8);
    expect(played.filter((paper) => paper === 2)).toHaveLength(2);
  });

  it('preparar os tempos do compasso seguinte não alonga o atual', () => {
    // Como no app: o metrônomo passa a 5 assim que o compasso é preparado.
    const plan = planFor({ changes: { '0:1': { rest: 2 }, '1:0': { beats: 5 } } });
    const next = createAdvanceSequence(plan);
    let beatsPerMeasure = 2;
    const played: number[] = [];
    for (let guard = 0; guard < 100; guard += 1) {
      const beat = next({ beatsPerMeasure, leadBeats: 0 });
      if (beat.kind === 'end') break;
      if (beat.kind === 'count-in') continue;
      played.push(plan.steps[beat.step]!.paper);
      if (beat.prepareStep !== null) {
        beatsPerMeasure = tempoAt(plan, beat.prepareStep).beatsPerMeasure ?? beatsPerMeasure;
      }
    }
    const count = (paper: number) => played.filter((item) => item === paper).length;
    expect([0, 1, 2, 3].map(count)).toEqual([2, 4, 5, 5]);
  });

  it('antecipa a linha seguinte pelos tempos pedidos', () => {
    const shown = (leadBeats: number) =>
      play(planFor(), { leadBeats }).beats.map((beat) => (beat.showStep >= 2 ? 1 : 0));
    expect(shown(0)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(shown(1)).toEqual([0, 0, 0, 1, 1, 1, 1, 1]);
    // Mais que um compasso inteiro de antecipação.
    expect(shown(3)).toEqual([0, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('o progresso enche junto com a antecipação e recomeça na outra linha', () => {
    const { beats } = play(planFor(), { leadBeats: 1 });
    expect(beats.slice(0, 4).map((beat) => beat.value)).toEqual([1 / 3, 2 / 3, 1, 1]);
    expect(beats[4]!.stretchKey).not.toBe(beats[3]!.stretchKey);
    expect(beats[4]!.value).toBeCloseTo(1 / 3);
  });

  it('começa no passo escolhido, sem passar do fim', () => {
    expect(play(planFor({ startStep: 2 })).beats[0]!.step).toBe(2);
    expect(play(planFor({ startStep: 99 })).beats[0]!.step).toBe(3);
  });
});

describe('untilLockedPage', () => {
  const paper = paperOrder(
    buildMeasureMap({
      numPages: 3,
      bandsFor: () => [band],
      barsFor: () => [],
      tocEntries: [],
    }),
  );
  const plan = (startStep: number) => ({
    paper,
    steps: performanceOrder(paper, [], 0),
    startStep,
  });

  it('para antes da primeira página bloqueada', () => {
    const cut = untilLockedPage(plan(0), new Set([3]))!;
    expect(cut.steps.map((step) => paper[step.paper]!.pageNumber)).toEqual([1, 2]);
    expect(untilLockedPage(plan(0), new Set())!.steps).toHaveLength(3);
  });

  it('ignora as bloqueadas que ficaram para trás e não começa numa delas', () => {
    expect(untilLockedPage(plan(2), new Set([1]))!.steps).toHaveLength(3);
    expect(untilLockedPage(plan(2), new Set([3]))).toBeNull();
    expect(untilLockedPage({ ...plan(0), steps: [] }, new Set())).toBeNull();
  });
});

describe('tempoAt', () => {
  it('devolve só o que foi marcado', () => {
    const plan = planFor({ changes: { '0:1': { bpm: 90 }, '1:0': { beats: 3 } } });
    expect(tempoAt(plan, 0)).toEqual({});
    expect(tempoAt(plan, 1)).toEqual({ bpm: 90 });
    expect(tempoAt(plan, 2)).toEqual({ bpm: 90, beatsPerMeasure: 3 });
  });

  it('não muda o acento num compasso maior que o metrônomo aceita', () => {
    expect(tempoAt(planFor({ changes: { '0:0': { beats: 12 } } }), 0)).toEqual({});
  });
});
