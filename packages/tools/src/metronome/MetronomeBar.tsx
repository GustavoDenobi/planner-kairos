import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconPause, IconPlay } from '@kairos/ui/icons';
import { Modal } from '@kairos/ui/Modal';
import { MetronomeSettings } from './MetronomeSettings';
import type { MetronomeController } from './useMetronome';

type MetronomeBarProps = {
  metronome: MetronomeController;
  /** Controles a mais, no fim da barra. */
  extra?: ReactNode;
  /** Colado na borda de baixo da barra (ex.: progresso). */
  bottomEdge?: ReactNode;
};

/** Barra do leitor: tocar e ver o andamento. Os ajustes ficam numa janela. */
export function MetronomeBar({ metronome, extra, bottomEdge }: MetronomeBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { bpm, beatsPerMeasure } = metronome;
  return (
    <div className="relative flex w-full shrink-0 flex-wrap items-center justify-center gap-2 border-b border-border bg-surface px-3 py-2 sm:gap-3">
      <MetronomePlayButton metronome={metronome} className="h-9 w-9" iconClassName="h-4 w-4" />
      <button
        type="button"
        onClick={() => setSettingsOpen(true)}
        aria-label={`Ajustar o metrônomo: ${bpm} batidas por minuto, ${beatsPerMeasure} por compasso`}
        title="Ajustar o metrônomo"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-border/60 px-3 text-sm text-text hover:bg-border"
      >
        <MetronomePulse metronome={metronome}>
          <span className="font-semibold tabular-nums">{bpm}</span> BPM
        </MetronomePulse>
        {beatsPerMeasure > 1 ? (
          <span className="text-muted">· {beatsPerMeasure} tempos</span>
        ) : null}
      </button>

      {extra}
      {bottomEdge}
      {createPortal(
        <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Metrônomo">
          <MetronomeSettings metronome={metronome} />
        </Modal>,
        document.body,
      )}
    </div>
  );
}

export function MetronomePlayButton({
  metronome,
  className,
  iconClassName,
}: {
  metronome: MetronomeController;
  className: string;
  iconClassName: string;
}) {
  const { isPlaying, togglePlay } = metronome;
  return (
    <button
      type="button"
      onClick={() => void togglePlay()}
      aria-label={isPlaying ? 'Pausar metrônomo' : 'Iniciar metrônomo'}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-primary text-white hover:opacity-90 ${className}`}
    >
      {isPlaying ? <IconPause className={iconClassName} /> : <IconPlay className={iconClassName} />}
    </button>
  );
}

/** Pisca a cada batida, com outra cor no tempo forte. */
export function MetronomePulse({
  metronome,
  children,
}: {
  metronome: MetronomeController;
  children: ReactNode;
}) {
  const { isPlaying, beatPulse, downbeatPulse } = metronome;
  const beating = isPlaying && beatPulse > 0;
  return (
    <span
      // Outra chave a cada batida recomeça a animação.
      key={isPlaying ? beatPulse : 'idle'}
      className={`rounded px-1 ${beating ? 'metronome-bpm-pulse' : ''} ${
        beating && downbeatPulse ? 'metronome-bpm-pulse-downbeat' : ''
      }`}
    >
      {children}
    </span>
  );
}
