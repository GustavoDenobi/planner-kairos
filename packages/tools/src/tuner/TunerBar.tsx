import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '@kairos/ui/Modal';
import { formatSemitones } from './transpose-semitones';
import { TUNER_PITCH_MAX_HZ, TUNER_PITCH_MIN_HZ } from './tuner-pitch-detection';
import { TunerDisplay } from './TunerDisplay';
import { TunerSettings, type TunerSettingsValue } from './TunerSettings';
import { useMicrophone } from './useMicrophone';
import { usePitch } from './usePitch';

type TunerBarProps = {
  settings: TunerSettingsValue;
  /** Uma gravação está usando o microfone. */
  microphoneBlocked?: boolean;
};

/** Barra do leitor: a nota e o ponteiro. Referência e transposição ficam numa janela. */
export function TunerBar({ settings, microphoneBlocked = false }: TunerBarProps) {
  const { referenceA4Hz, semitones } = settings;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const microphone = useMicrophone();
  const pitch = usePitch(microphone.analyser, {
    minHz: TUNER_PITCH_MIN_HZ,
    maxHz: TUNER_PITCH_MAX_HZ,
    reference: referenceA4Hz,
  });

  useEffect(() => {
    if (microphoneBlocked) {
      microphone.stop();
      return;
    }
    void microphone.start();
    return () => microphone.stop();
  }, [microphone.start, microphone.stop, microphoneBlocked]);

  const transposition = semitones === 0 ? 'sem transposição' : formatSemitones(semitones);

  return (
    <div className="flex w-full shrink-0 items-center justify-center gap-2 border-b border-border bg-surface px-3 py-2 sm:gap-3">
      <button
        type="button"
        onClick={() => setSettingsOpen(true)}
        aria-label={`Ajustar o afinador: Lá em ${referenceA4Hz} hertz, ${transposition}`}
        title="Ajustar o afinador"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-border/60 px-3 text-sm text-text hover:bg-border max-sm:px-2.5"
      >
        <span>
          Lá <span className="font-semibold tabular-nums">{referenceA4Hz}</span>
          <span className="max-sm:hidden"> Hz</span>
        </span>
        {semitones !== 0 ? (
          <span className="tabular-nums text-muted">
            · {semitones > 0 ? '+' : '−'}
            {Math.abs(semitones)}
            <span className="max-sm:hidden">
              {Math.abs(semitones) === 1 ? ' semitom' : ' semitons'}
            </span>
          </span>
        ) : null}
      </button>

      {microphoneBlocked ? (
        <p className="min-w-0 text-sm text-muted">Encerre a gravação para usar o afinador.</p>
      ) : microphone.error ? (
        <>
          <p className="min-w-0 text-sm text-muted">{microphone.error}</p>
          <button
            type="button"
            onClick={() => void microphone.start()}
            className="h-9 shrink-0 rounded-lg bg-primary px-3 text-sm font-medium text-white hover:opacity-90"
          >
            Tentar de novo
          </button>
        </>
      ) : (
        <TunerDisplay
          source={pitch}
          transposeSemitones={semitones}
          referenceA4Hz={referenceA4Hz}
          className="min-w-0 max-w-2xl flex-1"
        />
      )}
      {createPortal(
        <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Afinador">
          <TunerSettings settings={settings} />
        </Modal>,
        document.body,
      )}
    </div>
  );
}
