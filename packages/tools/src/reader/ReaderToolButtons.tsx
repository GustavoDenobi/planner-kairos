import { useCallback, useState } from 'react';
import { IconGauge, IconMetronome, IconMic } from '@kairos/ui/icons';
import { useStudyRecordingSession } from '../recorder/recording-session-context';

/** Quais ferramentas estão abertas no leitor; metrônomo e afinador não abrem juntos. */
export function useReaderToolPanels({
  canRecord,
  onOpen,
}: {
  canRecord: boolean;
  /** Ao abrir qualquer ferramenta (ex.: fechar o painel de zoom). */
  onOpen?: () => void;
}) {
  const recording = useStudyRecordingSession();
  const [metronomeOpen, setMetronomeOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);

  const toggleMetronome = () => {
    if (!metronomeOpen) {
      onOpen?.();
      setTunerOpen(false);
    }
    setMetronomeOpen(!metronomeOpen);
  };
  const toggleTuner = () => {
    if (!tunerOpen) {
      onOpen?.();
      setMetronomeOpen(false);
    }
    setTunerOpen(!tunerOpen);
  };
  const toggleRecorder = () => {
    if (!recorderOpen) {
      onOpen?.();
    }
    setRecorderOpen(!recorderOpen);
  };
  const closeMetronome = useCallback(() => setMetronomeOpen(false), []);
  /** Fecha metrônomo e afinador (ex.: ao começar a anotar). */
  const closePracticePanels = useCallback(() => {
    setMetronomeOpen(false);
    setTunerOpen(false);
  }, []);

  return {
    canRecord,
    metronomeOpen,
    tunerOpen,
    recorderOpen,
    // Com uma gravação em andamento a barra fica sempre visível, mesmo que tenha começado em outra tela.
    recorderBarVisible: canRecord && (recorderOpen || recording.isMicrophoneClaimed),
    toggleMetronome,
    toggleTuner,
    toggleRecorder,
    closeMetronome,
    closePracticePanels,
  };
}

export type ReaderToolPanels = ReturnType<typeof useReaderToolPanels>;

/** Botões de metrônomo, afinador e gravador da barra do leitor. */
export function ReaderToolButtons({
  panels,
  buttonClassName,
}: {
  panels: ReaderToolPanels;
  buttonClassName: (active: boolean) => string;
}) {
  const recording = useStudyRecordingSession();
  const { metronomeOpen, tunerOpen, recorderOpen, recorderBarVisible } = panels;

  return (
    <>
      <button
        type="button"
        onClick={panels.toggleMetronome}
        aria-label={metronomeOpen ? 'Fechar metrônomo' : 'Abrir metrônomo'}
        aria-pressed={metronomeOpen}
        title={metronomeOpen ? 'Fechar metrônomo' : 'Metrônomo'}
        className={buttonClassName(metronomeOpen)}
      >
        <IconMetronome className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={panels.toggleTuner}
        aria-label={tunerOpen ? 'Fechar afinador' : 'Abrir afinador'}
        aria-pressed={tunerOpen}
        title={tunerOpen ? 'Fechar afinador' : 'Afinador'}
        className={buttonClassName(tunerOpen)}
      >
        <IconGauge className="h-4 w-4" />
      </button>
      {panels.canRecord ? (
        <button
          type="button"
          onClick={panels.toggleRecorder}
          aria-label={recorderOpen ? 'Fechar gravador' : 'Abrir gravador'}
          aria-pressed={recorderBarVisible}
          title={recorderOpen ? 'Fechar gravador' : 'Gravador'}
          className={`${buttonClassName(recorderBarVisible)} relative`}
        >
          <IconMic className="h-4 w-4" />
          {recording.isSessionActive ? (
            <span
              aria-hidden
              className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-600"
            />
          ) : null}
        </button>
      ) : null}
    </>
  );
}
