import { useEffect, useRef, useState } from 'react';
import type { PaperMeasure, PerformanceStep } from '@kairos/reader/render';
import type { ScoreReaderController } from '@kairos/reader/ui';
import type { MetronomeController } from '@kairos/tools/useMetronome';
import type { MetronomeBeatsPerMeasure } from '@kairos/tools/metronome-engine';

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

/** Um compasso na partitura: página, sistema e posição dele no sistema. */
export type MeasureRef = { pageNumber: number; index: number; measure: number };

/** O que tocar: a ordem de execução da peça e de que passo começar. */
export type AutoAdvancePlan = {
  paper: readonly PaperMeasure[];
  steps: readonly PerformanceStep[];
  startStep: number;
};

/** Compasso tocando agora, com a passada por ele (1ª, 2ª vez…). */
export type PlayingMeasure = MeasureRef & { pass: number };

type Options = {
  reader: ScoreReaderController;
  metronome: MetronomeController;
  /** Calculado ao dar play; null: nada a tocar. */
  getPlan: () => AutoAdvancePlan | null;
  /** Quantos tempos antes do fim da linha a tela já passa para a seguinte. */
  leadBeats?: number;
};

const systemOf = (measure: { pageNumber: number; index: number }) => `${measure.pageNumber}:${measure.index}`;

/**
 * Avanço automático na leitura linha a linha: segue a ordem de execução
 * (voltas e saltos incluídos) contando os tempos do metrônomo compasso a
 * compasso. A tela vai para a linha do compasso que vai tocar, `leadBeats`
 * tempos antes; onde um compasso muda os tempos ou o andamento, o metrônomo
 * muda um tempo antes. Um compasso de contagem antes de começar e, no último
 * tempo da peça, o metrônomo para.
 */
export function useAutoAdvance({ reader, metronome, getPlan, leadBeats = 0 }: Options) {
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
    const measureAt = (step: number) => paper[steps[step].paper];
    /** Deixa o metrônomo como o compasso pede (só o que foi definido). */
    const applyMeasure = (step: number) => {
      const measure = step < steps.length ? measureAt(step)?.info : undefined;
      if (!measure) return;
      const now = metronomeRef.current;
      if (measure.bpm != null && measure.bpm !== now.bpm) now.setBpm(measure.bpm);
      // O metrônomo acentua de 1 a 8; num compasso maior (pausa de vários
      // compassos) a contagem usa o total e o acento segue como estava.
      if (measure.beats != null && measure.beats <= 8 && measure.beats !== now.beatsPerMeasure) {
        now.setBeatsPerMeasure(measure.beats as MetronomeBeatsPerMeasure);
      }
    };
    // Uma pausa de vários compassos dura os tempos de todos eles.
    const beatsAt = (step: number) =>
      Math.max(1, measureAt(step)?.info?.beats ?? metronomeRef.current.beatsPerMeasure) *
      (measureAt(step)?.info?.span ?? 1);
    const publish = (step: number) => {
      const { pageNumber, index, measure } = measureAt(step);
      const pass = steps[step].pass;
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
    const show = (step: number) => {
      const measure = measureAt(step);
      const key = systemOf(measure);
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

    let step = Math.min(Math.max(0, plan.startStep), steps.length - 1);
    /** Tempos já tocados no compasso atual (0: ainda não começou). */
    let beat = 0;
    let countIn = -1;
    show(step);
    applyMeasure(step);
    publish(step);

    return subscribeBeat(() => {
      const { bpm, beatsPerMeasure } = metronomeRef.current;
      const beatMs = 60000 / bpm;
      if (countIn < 0) countIn = beatsPerMeasure;
      if (countIn > 0) {
        countIn -= 1;
        setProgress({
          value: (beatsPerMeasure - countIn) / beatsPerMeasure,
          durationMs: beatMs,
          key: 'count-in',
          countIn: true,
        });
        return;
      }
      beat += 1;
      if (beat > beatsAt(step)) {
        step += 1;
        beat = 1;
      }
      if (step >= steps.length) {
        metronomeRef.current.stop();
        return;
      }
      publish(step);
      // Último tempo do compasso: prepara o seguinte, ou para no fim da peça.
      if (beat === beatsAt(step)) {
        if (step + 1 >= steps.length) metronomeRef.current.stop();
        else applyMeasure(step + 1);
      }
      // A tela segue o compasso que vai tocar daqui a `lead` tempos.
      let ahead = step;
      let rest = Math.max(0, leadBeatsRef.current);
      let left = beatsAt(ahead) - beat;
      while (rest > left && ahead + 1 < steps.length) {
        rest -= left + 1;
        ahead += 1;
        left = beatsAt(ahead) - 1;
      }
      show(ahead);
      // Barra de progresso: o trecho seguido na mesma linha em que estamos.
      const line = systemOf(measureAt(step));
      let first = step;
      while (first > 0 && systemOf(measureAt(first - 1)) === line) first -= 1;
      let last = step;
      while (last + 1 < steps.length && systemOf(measureAt(last + 1)) === line) last += 1;
      let total = 0;
      let elapsed = beat;
      for (let index = first; index <= last; index += 1) {
        total += beatsAt(index);
        if (index < step) elapsed += beatsAt(index);
      }
      const lead = Math.min(Math.max(0, leadBeatsRef.current), total - 1);
      setProgress({
        value: Math.min(1, elapsed / Math.max(1, total - lead)),
        durationMs: beatMs,
        key: `${line}:${first}`,
        countIn: false,
      });
    });
  }, [active, subscribeBeat]);

  return { enabled, setEnabled, active, progress, current };
}
