import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScoreAnnotation } from '../format';
import type { MeasurePosition } from '../render';
import type { ScoreReaderController } from '../ui';
import {
  createAdvanceSequence,
  planStartStep,
  tempoAt,
  type AdvanceBeat,
  type AutoAdvancePlan,
  type PlaybackTempo,
} from './advance-sequence';

/** O que o avanço precisa do metrônomo (o de `@kairos/tools` serve). */
export type BeatSource = {
  isPlaying: boolean;
  bpm: number;
  beatsPerMeasure: number;
  /** Começa ou para; ao começar, `tempo` já vale no primeiro tempo. */
  togglePlay: (tempo?: PlaybackTempo) => Promise<void>;
  stop: () => void;
  /** Muda tempos e andamento só enquanto toca, sem mexer no que o usuário escolheu. */
  setPlaybackTempo: (tempo: PlaybackTempo) => void;
  subscribeBeat: (listener: () => void) => () => void;
};

export type AutoAdvanceProgressState = {
  /** 0–1, onde a barra chega no próximo tempo. */
  value: number;
  /** Quanto leva para chegar lá (um tempo), em ms. */
  durationMs: number;
  /** Muda a cada sistema: a barra recomeça do zero sem animar para trás. */
  key: string;
  countIn: boolean;
};

const IDLE: AutoAdvanceProgressState = { value: 0, durationMs: 0, key: 'idle', countIn: false };

/** Ao pausar: continuar dali no próximo play ou voltar ao compasso escolhido (ou ao início). */
export type PauseBehavior = 'return' | 'stay';

/** Compasso tocando agora, com a passada por ele (1ª, 2ª vez…). */
export type PlayingMeasure = MeasurePosition & { pass: number };

type Options<T extends ScoreAnnotation> = {
  reader: ScoreReaderController<T>;
  metronome: BeatSource;
  /** Calculado ao dar play; null: nada a tocar. */
  getPlan: () => AutoAdvancePlan | null;
  /** Quantos tempos antes do fim da linha a tela já passa para a seguinte. */
  leadBeats?: number;
};

const systemOf = (measure: { pageNumber: number; index: number }) =>
  `${measure.pageNumber}:${measure.index}`;

/**
 * Avanço automático na leitura linha a linha: segue a ordem de execução
 * (voltas e saltos incluídos) contando os tempos do metrônomo compasso a
 * compasso. A tela vai para a linha do compasso que vai tocar, `leadBeats`
 * tempos antes; se essa linha já aparece inteira (telas grandes), espera ela
 * começar e desliza devagar enquanto ela toca. Onde um compasso muda os tempos ou o andamento, o metrônomo
 * muda um tempo antes. Um compasso de contagem antes de começar e, no último
 * tempo da peça, o metrônomo para.
 */
export function useAutoAdvance<T extends ScoreAnnotation>({
  reader,
  metronome,
  getPlan,
  leadBeats = 0,
}: Options<T>) {
  const [enabled, setEnabled] = useState(false);
  const [progress, setProgress] = useState<AutoAdvanceProgressState>(IDLE);
  const [current, setCurrent] = useState<PlayingMeasure | null>(null);
  const leadBeatsRef = useRef(leadBeats);
  leadBeatsRef.current = leadBeats;
  const getPlanRef = useRef(getPlan);
  getPlanRef.current = getPlan;
  const active = enabled && metronome.isPlaying && reader.lineMode;

  const readerRef = useRef(reader);
  readerRef.current = reader;
  const metronomeRef = useRef(metronome);
  metronomeRef.current = metronome;

  const { subscribeBeat } = metronome;
  useEffect(() => {
    if (!active) {
      setProgress(IDLE);
      setCurrent(null);
      return;
    }
    const plan = getPlanRef.current();
    if (!plan || plan.steps.length === 0) return;
    const { paper, steps } = plan;
    const measureAt = (step: number) => paper[steps[step]!.paper]!;
    const publish = (step: number) => {
      const { pageNumber, index, measure } = measureAt(step);
      const pass = steps[step]!.pass;
      setCurrent((previous) =>
        previous &&
        previous.pageNumber === pageNumber &&
        previous.index === index &&
        previous.measure === measure &&
        previous.pass === pass
          ? previous
          : { pageNumber, index, measure, pass },
      );
    };
    /** Leva a linha do compasso ao topo (o passo seguinte rola; outro salta). */
    let shown: string | null = null;
    /** Passo mais adiante que a tela já atendeu: ela não volta por causa dele. */
    let shownStep = -1;
    const show = (step: number) => {
      const measure = measureAt(step);
      const key = systemOf(measure);
      shownStep = Math.max(shownStep, step);
      if (key === shown) return;
      shown = key;
      const position = readerRef.current.getLineSystem();
      if (position && systemOf(position.current) === key) return;
      if (position?.next && systemOf(position.next) === key) {
        readerRef.current.advanceLineSystem();
      } else {
        readerRef.current.goToLineSystem(measure.pageNumber, measure.index);
      }
    };

    /**
     * Linha para onde a tela desliza, quanto da linha já tinha tocado ao
     * começar (`base`, 0–1) e quanto já foi pedido (`done`).
     */
    let glide: { key: string; base: number; done: number } | null = null;
    const follow = (
      { step, showStep, value, previousValue }: Extract<AdvanceBeat, { kind: 'play' }>,
      durationMs: number,
    ) => {
      const ahead = measureAt(showStep);
      const aheadKey = systemOf(ahead);
      if (
        aheadKey !== shown &&
        !readerRef.current.lineSystemVisible(ahead.pageNumber, ahead.index)
      ) {
        glide = null;
        readerRef.current.stopGlide();
        show(showStep);
        return;
      }
      if (aheadKey === shown) shownStep = Math.max(shownStep, showStep);
      const playing = measureAt(step);
      const key = systemOf(playing);
      // A linha que começou já estava à vista: agora sim a tela vai até ela.
      const starts = key !== shown && step > shownStep;
      if (starts) {
        shown = key;
        shownStep = step;
        glide = { key, base: previousValue, done: previousValue };
      }
      if (!glide || glide.key !== key || glide.done >= 1) return;
      const { base, done } = glide;
      const moving = readerRef.current.glideLineSystem(playing.pageNumber, playing.index, {
        from: (done - base) / (1 - base),
        to: (value - base) / (1 - base),
        durationMs,
        resume: !starts,
      });
      glide = moving ? { key, base, done: value } : null;
    };

    const nextBeat = createAdvanceSequence(plan);
    const start = planStartStep(plan);
    const first = measureAt(start);
    if (!plan.resumed || !readerRef.current.lineSystemVisible(first.pageNumber, first.index)) {
      show(start);
    }
    // Se o avanço foi ligado com o metrônomo já tocando.
    metronomeRef.current.setPlaybackTempo(tempoAt(plan, start));
    publish(start);

    const unsubscribe = subscribeBeat(() => {
      const { bpm, beatsPerMeasure } = metronomeRef.current;
      const durationMs = 60000 / bpm;
      const beat = nextBeat({ beatsPerMeasure, leadBeats: leadBeatsRef.current });
      if (beat.kind === 'count-in') {
        setProgress({ value: beat.value, durationMs, key: 'count-in', countIn: true });
        return;
      }
      if (beat.kind === 'end') {
        metronomeRef.current.stop();
        return;
      }
      publish(beat.step);
      if (beat.last) metronomeRef.current.stop();
      else if (beat.prepareStep !== null) {
        metronomeRef.current.setPlaybackTempo(tempoAt(plan, beat.prepareStep));
      }
      follow(beat, durationMs);
      setProgress({ value: beat.value, durationMs, key: beat.stretchKey, countIn: false });
    });
    return () => {
      unsubscribe();
      readerRef.current.stopGlide();
    };
  }, [active, subscribeBeat]);

  /** Play do metrônomo: com o avanço ligado, já começa no andamento do 1º compasso. */
  const { togglePlay: toggleMetronome, isPlaying } = metronome;
  const { lineMode } = reader;
  const togglePlay = useCallback(() => {
    const plan = enabled && lineMode && !isPlaying ? getPlanRef.current() : null;
    return toggleMetronome(plan ? tempoAt(plan, planStartStep(plan)) : undefined);
  }, [enabled, isPlaying, lineMode, toggleMetronome]);

  return { enabled, setEnabled, active, progress, current, togglePlay };
}
