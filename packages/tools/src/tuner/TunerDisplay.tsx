import type { Source } from '@audio-ui/core';
import { useEffect, useRef } from 'react';
import {
  formatCipherLetter,
  pitchClassSolfege,
  transposePitchReading,
} from './tuner-pitch-display';
import type { TunerReferenceA4Hz } from './tuner-reference-a4';
import type { PitchReading } from './usePitch';

const RANGE_CENTS = 50;
const MARKS = [-25, 0, 25] as const;
const NEEDLE_DAMPING = 0.2;

type TunerDisplayProps = {
  source: Source<PitchReading | null>;
  transposeSemitones?: number;
  referenceA4Hz?: TunerReferenceA4Hz;
  tolerance?: number;
  /** `large`: nota grande em cima do ponteiro, com a orientação por escrito. */
  size?: 'compact' | 'large';
  className?: string;
};

function spoken(reading: PitchReading, tolerance: number): string {
  const cipher = formatCipherLetter(reading.name);
  const solfege = pitchClassSolfege(reading.name);
  const note = `${cipher} ${solfege} ${reading.octave}`;
  const cents = Math.round(reading.cents);
  if (Math.abs(reading.cents) <= tolerance) {
    return `${note}, afinado`;
  }
  return `${note}, ${Math.abs(cents)} cents ${cents > 0 ? 'agudo' : 'grave'}`;
}

/** O que fazer com a afinação, em palavras. */
export function tuningHint(cents: number, tolerance: number): string {
  if (Math.abs(cents) <= tolerance) return 'Afinado';
  const amount = Math.round(Math.abs(cents));
  return cents < 0 ? `Grave: suba ${amount} cents` : `Agudo: desça ${amount} cents`;
}

export function TunerDisplay({
  source,
  transposeSemitones = 0,
  referenceA4Hz = 440,
  tolerance = 5,
  size = 'compact',
  className = '',
}: TunerDisplayProps) {
  const large = size === 'large';
  const root = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const solfege = useRef<HTMLSpanElement>(null);
  const hint = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = root.current;
    const track = trackRef.current;
    const needle = needleRef.current;
    const nodes = [note, solfege, hint].map((ref) =>
      ref.current?.appendChild(document.createTextNode('')),
    );
    const [noteNode, solfegeNode, hintNode] = nodes;
    if (!(element && track && needle && noteNode && solfegeNode && hintNode)) {
      return;
    }

    let targetCents = 0;
    let smoothCents = 0;
    let inTune = false;
    let idle = true;
    let lastReading: PitchReading | null = null;

    const applyTrackState = () => {
      if (idle) {
        track.setAttribute('data-idle', '');
        track.removeAttribute('data-in-tune');
        return;
      }
      track.removeAttribute('data-idle');
      if (inTune) {
        track.setAttribute('data-in-tune', '');
      } else {
        track.removeAttribute('data-in-tune');
      }
    };

    const applyNeedlePosition = () => {
      needle.style.left = `calc(50% + ${smoothCents} * 1%)`;
    };

    const paintDisplay = () => {
      if (!lastReading) {
        noteNode.data = '–';
        solfegeNode.data = '';
        hintNode.data = 'Toque uma nota';
        element.setAttribute('data-idle', '');
        element.removeAttribute('data-in-tune');
        element.setAttribute('aria-valuenow', '0');
        element.setAttribute('aria-valuetext', 'Sem som');
        return;
      }

      const offset = Math.round(lastReading.cents);
      noteNode.data = formatCipherLetter(lastReading.name);
      solfegeNode.data = `${pitchClassSolfege(lastReading.name)} ${lastReading.octave}`;

      hintNode.data = idle ? 'Toque uma nota' : tuningHint(lastReading.cents, tolerance);

      if (idle) {
        element.setAttribute('data-idle', '');
        element.removeAttribute('data-in-tune');
        element.setAttribute('aria-valuenow', String(offset));
        element.setAttribute('aria-valuetext', 'Sem som');
        return;
      }

      element.removeAttribute('data-idle');
      if (Math.abs(lastReading.cents) <= tolerance) {
        element.setAttribute('data-in-tune', '');
      } else {
        element.removeAttribute('data-in-tune');
      }
      element.setAttribute('aria-valuenow', String(offset));
      element.setAttribute('aria-valuetext', spoken(lastReading, tolerance));
    };

    const syncFromSource = () => {
      const raw = source.getSnapshot();
      const reading =
        raw === null
          ? null
          : transposePitchReading(raw, transposeSemitones, referenceA4Hz);

      if (!reading) {
        inTune = false;
        idle = true;
      } else {
        lastReading = reading;
        targetCents = reading.cents;
        inTune = Math.abs(reading.cents) <= tolerance;
        idle = false;
      }

      paintDisplay();
      applyTrackState();
    };

    let frameId = 0;
    const tick = () => {
      frameId = requestAnimationFrame(tick);
      const delta = targetCents - smoothCents;
      if (Math.abs(delta) < 0.04) {
        smoothCents = targetCents;
      } else {
        smoothCents += delta * NEEDLE_DAMPING;
      }
      applyNeedlePosition();
    };

    syncFromSource();
    applyNeedlePosition();
    frameId = requestAnimationFrame(tick);
    const unsubscribe = source.subscribe(syncFromSource);

    return () => {
      cancelAnimationFrame(frameId);
      unsubscribe();
      for (const node of nodes) {
        node?.remove();
      }
    };
  }, [referenceA4Hz, source, tolerance, transposeSemitones]);

  return (
    <div
      ref={root}
      role="meter"
      aria-label="Afinador"
      aria-valuemin={-RANGE_CENTS}
      aria-valuemax={RANGE_CENTS}
      aria-valuenow={0}
      aria-valuetext="Sem som"
      data-idle=""
      className={`group/tuner flex ${
        large ? 'flex-col items-center gap-2' : 'items-center gap-2 sm:gap-3'
      } ${className}`}
    >
      <div
        aria-hidden
        className={`flex shrink-0 items-baseline leading-none ${
          large ? 'justify-center gap-2' : 'w-[5.25rem] justify-end gap-1'
        }`}
      >
        <span
          ref={note}
          className={`font-semibold tabular-nums text-text group-data-idle/tuner:text-muted group-data-idle/tuner:opacity-60 group-data-in-tune/tuner:text-[var(--color-tuner-in-tune-needle)] ${
            large ? 'text-6xl' : 'text-2xl'
          }`}
        />
        <span
          ref={solfege}
          className={`whitespace-nowrap tabular-nums text-muted group-data-idle/tuner:opacity-60 ${
            large ? 'text-lg empty:hidden' : 'min-w-11 text-xs'
          }`}
        />
      </div>

      <div
        aria-hidden
        className={`flex min-w-0 items-center gap-2 text-muted ${
          large ? 'w-full text-lg' : 'flex-1 text-sm'
        }`}
      >
        <span className="shrink-0 leading-none">♭</span>
        <div
          ref={trackRef}
          data-idle=""
          className={`group/track relative flex-1 overflow-hidden rounded-lg bg-border/60 transition-[background-color,opacity] duration-150 data-idle:opacity-60 data-in-tune:bg-tuner-in-tune ${
            large ? 'h-12' : 'h-9'
          }`}
        >
          {/* Faixa do afinado, para onde levar o ponteiro. */}
          <span
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 bg-tuner-in-tune"
            style={{ width: `${tolerance * 2}%` }}
          />
          {MARKS.map((mark) => (
            <span
              key={mark}
              className={`pointer-events-none absolute bottom-0 w-px -translate-x-1/2 bg-muted/60 ${
                mark === 0 ? 'h-full' : 'h-1/3'
              }`}
              style={{ left: `${50 + mark}%` }}
            />
          ))}
          <span
            ref={needleRef}
            className="pointer-events-none absolute bottom-1 top-1 z-[1] w-1 -translate-x-1/2 rounded-full bg-text group-data-idle/track:bg-muted group-data-idle/track:opacity-50 group-data-in-tune/track:bg-tuner-in-tune-needle"
            style={{ left: '50%' }}
          />
        </div>
        <span className="shrink-0 leading-none">♯</span>
      </div>

      <span
        ref={hint}
        aria-hidden
        className={`shrink-0 text-sm tabular-nums text-muted group-data-in-tune/tuner:font-semibold group-data-in-tune/tuner:text-[var(--color-tuner-in-tune-needle)] ${
          large ? '' : 'w-40 max-sm:hidden'
        }`}
      />
    </div>
  );
}
