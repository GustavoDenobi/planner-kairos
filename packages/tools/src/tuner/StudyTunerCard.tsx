import { useEffect } from 'react';
import { IconMic, IconTuningFork } from '@kairos/ui/icons';
import { TUNER_PITCH_MAX_HZ, TUNER_PITCH_MIN_HZ } from './tuner-pitch-detection';
import { TunerDisplay } from './TunerDisplay';
import { TunerSettings, type TransposePartOption } from './TunerSettings';
import { useMicrophone } from './useMicrophone';
import { usePitch } from './usePitch';
import { useTunerTransposeControls } from './useTunerTransposeControls';

type StudyTunerCardProps = {
  userId: string | null;
  partOptions: TransposePartOption[];
  onRegisterMicStop?: (stop: (() => void) | null) => void;
  microphoneBlocked?: boolean;
};

export function StudyTunerCard({
  userId,
  partOptions,
  onRegisterMicStop,
  microphoneBlocked = false,
}: StudyTunerCardProps) {
  const settings = useTunerTransposeControls({ userId, partOptions });
  const microphone = useMicrophone();
  const pitch = usePitch(microphone.analyser, {
    minHz: TUNER_PITCH_MIN_HZ,
    maxHz: TUNER_PITCH_MAX_HZ,
    reference: settings.referenceA4Hz,
  });

  useEffect(() => () => microphone.stop(), [microphone.stop]);

  useEffect(() => {
    onRegisterMicStop?.(microphone.stop);
    return () => onRegisterMicStop?.(null);
  }, [microphone.stop, onRegisterMicStop]);

  useEffect(() => {
    if (microphoneBlocked) {
      microphone.stop();
    }
  }, [microphoneBlocked, microphone.stop]);

  return (
    <section
      aria-labelledby="study-tuner-heading"
      className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex h-9 shrink-0 items-center justify-between gap-3">
        <h2
          id="study-tuner-heading"
          className="flex min-w-0 items-center gap-2 text-base font-semibold text-text"
        >
          <IconTuningFork className="h-5 w-5 shrink-0" aria-hidden />
          Afinador
        </h2>
        {microphone.isListening ? (
          <button
            type="button"
            onClick={microphone.stop}
            className="h-9 shrink-0 rounded-lg bg-border/60 px-3 text-sm text-text hover:bg-border"
          >
            Desligar
          </button>
        ) : null}
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col justify-center gap-5">
        {/* Altura fixa: ligar o microfone não empurra os ajustes. */}
        <div className="flex h-40 flex-col items-center justify-center gap-3 text-center">
          {microphone.isListening ? (
            <TunerDisplay
              source={pitch}
              transposeSemitones={settings.semitones}
              referenceA4Hz={settings.referenceA4Hz}
              size="large"
              className="w-full"
            />
          ) : microphoneBlocked ? (
            <p className="text-sm text-muted">Encerre a gravação para usar o afinador.</p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void microphone.start()}
                className="inline-flex h-12 items-center gap-2 rounded-lg bg-primary px-5 text-base font-medium text-white hover:opacity-90"
              >
                <IconMic className="h-5 w-5" aria-hidden />
                {microphone.error ? 'Tentar de novo' : 'Ligar o microfone'}
              </button>
              <p className="text-sm text-muted">
                {microphone.error ?? 'O afinador escuta e mostra a nota que você toca.'}
              </p>
            </>
          )}
        </div>
        <TunerSettings settings={settings} />
      </div>
    </section>
  );
}
