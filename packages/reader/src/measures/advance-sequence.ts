import type { PaperMeasure, PerformanceStep } from '../render';

/** O que tocar: a ordem de execução da peça e de que passo começar. */
export type AutoAdvancePlan = {
  paper: readonly PaperMeasure[];
  steps: readonly PerformanceStep[];
  startStep: number;
  /** Continua de onde pausou: se a linha está à vista, a tela não sai do lugar. */
  resumed?: boolean;
};

/** O que a partitura pede ao metrônomo; ausente: fica como está. */
export type PlaybackTempo = { bpm?: number; beatsPerMeasure?: number };

/** O metrônomo acentua de 1 a 8 tempos. */
const MAX_ACCENTED_BEATS = 8;

/** O que fazer num tempo do metrônomo. */
export type AdvanceBeat =
  | { kind: 'count-in'; value: number }
  | { kind: 'end' }
  | {
      kind: 'play';
      step: number;
      /** Passo cuja linha deve estar no topo da tela. */
      showStep: number;
      /** Último tempo do compasso: passo que o metrônomo já deve preparar. */
      prepareStep: number | null;
      /** Último tempo da peça: este ainda soa, o próximo não. */
      last: boolean;
      /** 0–1, o trecho seguido na mesma linha, e qual trecho é. */
      value: number;
      /** O `value` do tempo anterior (0 no começo do trecho). */
      previousValue: number;
      stretchKey: string;
    };

const lineOf = (measure: PaperMeasure) => `${measure.pageNumber}:${measure.index}`;

export function planStartStep(plan: AutoAdvancePlan): number {
  return Math.min(Math.max(0, plan.startStep), plan.steps.length - 1);
}

/**
 * O plano até a primeira página que não pode ser mostrada (lição ainda não
 * liberada); null quando ele já começaria numa delas.
 */
export function untilLockedPage(
  plan: AutoAdvancePlan,
  lockedPages: ReadonlySet<number>,
): AutoAdvancePlan | null {
  if (plan.steps.length === 0) return null;
  const start = planStartStep(plan);
  let end = start;
  while (
    end < plan.steps.length &&
    !lockedPages.has(plan.paper[plan.steps[end]!.paper]!.pageNumber)
  ) {
    end += 1;
  }
  return end === start ? null : { ...plan, steps: plan.steps.slice(0, end) };
}

/** Tempos e andamento marcados para o compasso de um passo. */
export function tempoAt(plan: AutoAdvancePlan, step: number): PlaybackTempo {
  const at = plan.steps[step];
  const info = at ? plan.paper[at.paper]?.info : undefined;
  const tempo: PlaybackTempo = {};
  if (info?.bpm != null) tempo.bpm = info.bpm;
  // Num compasso maior que isso a contagem usa o total e o acento segue como estava.
  if (info?.beats != null && info.beats <= MAX_ACCENTED_BEATS) tempo.beatsPerMeasure = info.beats;
  return tempo;
}

/**
 * A sequência do avanço, tempo a tempo: um compasso de contagem e depois os
 * passos da execução. Só conta; quem usa rola a tela e mexe no metrônomo.
 */
export function createAdvanceSequence(plan: AutoAdvancePlan) {
  const { paper, steps } = plan;
  const measureAt = (step: number) => paper[steps[step]!.paper]!;
  const start = planStartStep(plan);
  /** Tempos marcados que valem em cada passo desde o começo; antes da 1ª marca, nada. */
  const markedBeats: (number | undefined)[] = [];
  for (let at = start; at < steps.length; at += 1) {
    markedBeats[at] = measureAt(at).info?.beats ?? markedBeats[at - 1];
  }
  let step = start;
  /** Último passo cujos tempos já foram pedidos ao metrônomo. */
  let prepared = start;
  /** Tempos escolhidos no metrônomo, para os compassos sem marca. */
  let chosenBeats = 1;
  /** Tempos já tocados no compasso atual (0: ainda não começou). */
  let beat = 0;
  let countIn = -1;

  return (now: { beatsPerMeasure: number; leadBeats: number }): AdvanceBeat => {
    // Preparado um compasso com marca, o metrônomo já mostra os tempos dele, e
    // não os do atual: sem guardar os de antes, o atual ficaria mais longo.
    if (markedBeats[prepared] === undefined) chosenBeats = now.beatsPerMeasure;
    // Uma pausa de vários compassos dura os tempos de todos eles.
    const beatsAt = (at: number) =>
      Math.max(1, markedBeats[at] ?? measureAt(at).info?.beats ?? chosenBeats) *
      (measureAt(at).info?.span ?? 1);
    const leadBeats = Math.max(0, now.leadBeats);

    if (countIn < 0) countIn = now.beatsPerMeasure;
    if (countIn > 0) {
      countIn -= 1;
      return {
        kind: 'count-in',
        value: (now.beatsPerMeasure - countIn) / now.beatsPerMeasure,
      };
    }

    if (step < steps.length) {
      beat += 1;
      if (beat > beatsAt(step)) {
        step += 1;
        beat = 1;
      }
    }
    if (step >= steps.length) return { kind: 'end' };

    const measureEnds = beat === beatsAt(step);
    const last = measureEnds && step + 1 >= steps.length;
    if (measureEnds && !last) prepared = step + 1;

    // A tela segue o compasso que vai tocar daqui a `leadBeats` tempos.
    let showStep = step;
    let rest = leadBeats;
    let left = beatsAt(showStep) - beat;
    while (rest > left && showStep + 1 < steps.length) {
      rest -= left + 1;
      showStep += 1;
      left = beatsAt(showStep) - 1;
    }

    // Progresso: o trecho seguido na mesma linha em que estamos.
    const line = lineOf(measureAt(step));
    let first = step;
    while (first > 0 && lineOf(measureAt(first - 1)) === line) first -= 1;
    let final = step;
    while (final + 1 < steps.length && lineOf(measureAt(final + 1)) === line) final += 1;
    let total = 0;
    let elapsed = beat;
    for (let index = first; index <= final; index += 1) {
      total += beatsAt(index);
      if (index < step) elapsed += beatsAt(index);
    }
    const lead = Math.min(leadBeats, total - 1);

    return {
      kind: 'play',
      step,
      showStep,
      prepareStep: measureEnds && !last ? step + 1 : null,
      last,
      value: Math.min(1, elapsed / Math.max(1, total - lead)),
      previousValue: Math.min(1, (elapsed - 1) / Math.max(1, total - lead)),
      stretchKey: `${line}:${first}`,
    };
  };
}
