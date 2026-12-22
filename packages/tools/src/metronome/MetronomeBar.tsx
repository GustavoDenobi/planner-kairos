import { useState, type ReactNode } from 'react';
import { IconPause, IconPlay, IconX } from '@kairos/ui/icons';
import {
  METRONOME_BEATS_OPTIONS,
  type MetronomeBeatsPerMeasure,
} from './metronome-engine';
import { useMetronome, type MetronomeController } from './useMetronome';

type MetronomeBarProps = {
  userId: string | null;
  onClose?: () => void;
  variant?: 'toolbar' | 'embedded';
  /** Metrônomo de fora, para quem precisa ouvir os tempos (ex.: avanço automático). */
  metronome?: MetronomeController;
  /** Controles a mais, antes do botão de fechar. */
  extra?: ReactNode;
  /** Colado na borda de baixo da barra (ex.: progresso). */
  bottomEdge?: ReactNode;
};

export function MetronomeBar(props: MetronomeBarProps) {
  return props.metronome ? (
    <MetronomeBarView {...props} metronome={props.metronome} />
  ) : (
    <OwnMetronomeBar {...props} />
  );
}

function OwnMetronomeBar(props: MetronomeBarProps) {
  const metronome = useMetronome({ userId: props.userId });
  return <MetronomeBarView {...props} metronome={metronome} />;
}

function MetronomeBarView({
  onClose,
  variant = 'toolbar',
  metronome,
  extra,
  bottomEdge,
}: MetronomeBarProps & { metronome: MetronomeController }) {
  const {
    isPlaying,
    beatPulse,
    downbeatPulse,
    bpm,
    beatsPerMeasure,
    minBpm,
    maxBpm,
    togglePlay,
    stop,
    setBpm,
    setBeatsPerMeasure,
    registerTap,
  } = metronome;

  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState('');
  const commitBpmDraft = () => {
    // Escape já fechou o campo: o blur que vem depois não salva nada.
    if (!editingBpm) return;
    setEditingBpm(false);
    const typed = Number.parseInt(bpmDraft, 10);
    if (Number.isFinite(typed)) setBpm(typed);
  };

  const handleClose = () => {
    stop();
    onClose?.();
  };

  const wrapperClass =
    variant === 'embedded'
      ? 'flex flex-wrap items-center justify-center gap-3 py-2'
      : 'relative flex w-full shrink-0 flex-wrap items-center justify-center gap-2 border-b border-border bg-surface px-3 py-2 sm:gap-3';

  return (
    <div className={wrapperClass}>
      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={isPlaying ? 'Pausar metrônomo' : 'Iniciar metrônomo'}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-text"
      >
        {isPlaying ? <IconPause className="h-4 w-4" /> : <IconPlay className="h-4 w-4" />}
      </button>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => setBpm(bpm - 1)}
          disabled={bpm <= minBpm}
          aria-label="Diminuir BPM"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-sm text-text disabled:opacity-40"
        >
          −
        </button>

        {editingBpm ? (
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoFocus
            value={bpmDraft}
            onChange={(event) => setBpmDraft(event.target.value.replace(/\D/g, '').slice(0, 3))}
            onFocus={(event) => event.currentTarget.select()}
            onBlur={commitBpmDraft}
            onKeyDown={(event) => {
              // Setas e PageUp/Down aqui editam o número, não viram a página.
              event.stopPropagation();
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                setEditingBpm(false);
              }
            }}
            aria-label={`Batidas por minuto (${minBpm} a ${maxBpm})`}
            className="h-8 w-14 rounded-lg border border-primary bg-surface px-1 text-center tabular-nums text-sm font-medium text-text outline-none"
          />
        ) : (
          <button
            type="button"
            key={isPlaying ? beatPulse : 'idle'}
            onClick={() => {
              setBpmDraft(String(bpm));
              setEditingBpm(true);
            }}
            aria-label={`${bpm} batidas por minuto. Tocar para digitar outro valor`}
            title="Digitar o andamento"
            className={`inline-flex h-8 min-w-10 items-center justify-center rounded-lg bg-border/60 px-2 tabular-nums text-sm font-medium text-text ${
              isPlaying && beatPulse > 0 ? 'metronome-bpm-pulse' : ''
            } ${isPlaying && beatPulse > 0 && downbeatPulse ? 'metronome-bpm-pulse-downbeat' : ''}`}
          >
            {bpm}
          </button>
        )}

        <button
          type="button"
          onClick={() => setBpm(bpm + 1)}
          disabled={bpm >= maxBpm}
          aria-label="Aumentar BPM"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-sm text-text disabled:opacity-40"
        >
          +
        </button>
      </div>

      <label className="sr-only" htmlFor="metronome-beats-per-measure">
        Tempos por compasso
      </label>
      <select
        id="metronome-beats-per-measure"
        value={beatsPerMeasure}
        onChange={(event) =>
          setBeatsPerMeasure(Number(event.target.value) as MetronomeBeatsPerMeasure)
        }
        aria-label="Tempos por compasso"
        className="inline-flex h-8 shrink-0 rounded-lg border border-border bg-surface px-2 text-sm text-text"
      >
        {METRONOME_BEATS_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={registerTap}
        aria-label="Marcar tempo"
        title="Marcar tempo"
        className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-border px-2.5 text-sm text-text"
      >
        <span className="sm:hidden">Tap</span>
        <span className="hidden sm:inline">Marcar</span>
      </button>

      {extra}

      {onClose ? (
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar metrônomo"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted hover:text-text"
        >
          <IconX className="h-4 w-4" />
        </button>
      ) : null}
      {bottomEdge}
    </div>
  );
}
