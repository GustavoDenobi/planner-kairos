import { useState } from 'react';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { METRONOME_BEATS_OPTIONS } from './metronome-engine';
import type { MetronomeController } from './useMetronome';

const STEP_BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-border/60 text-xl text-text hover:bg-border disabled:opacity-40';

/** Andamento e compasso, com nome em cada campo. Na janela da barra e no cartão de Ferramentas. */
export function MetronomeSettings({ metronome }: { metronome: MetronomeController }) {
  const { bpm, beatsPerMeasure, minBpm, maxBpm, setBpm, setBeatsPerMeasure, registerTap } =
    metronome;
  /** O que está sendo digitado; null fora da edição. */
  const [draft, setDraft] = useState<string | null>(null);
  const commitDraft = () => {
    // Escape já fechou a edição: o blur que vem depois não salva nada.
    if (draft === null) return;
    setDraft(null);
    const typed = Number.parseInt(draft, 10);
    if (Number.isFinite(typed)) setBpm(typed);
  };

  return (
    // As setas aqui mexem nos campos, não viram a página da partitura.
    <div className="space-y-5" onKeyDown={(event) => event.stopPropagation()}>
      <section>
        <h3 className="mb-2 text-sm font-medium text-text">Andamento (batidas por minuto)</h3>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setBpm(bpm - 1)}
            disabled={bpm <= minBpm}
            aria-label="Diminuir BPM"
            className={STEP_BUTTON}
          >
            −
          </button>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={draft ?? String(bpm)}
            onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 3))}
            onFocus={(event) => {
              setDraft(String(bpm));
              event.currentTarget.select();
            }}
            onBlur={commitDraft}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              else if (event.key === 'Escape') setDraft(null);
            }}
            aria-label={`Batidas por minuto (${minBpm} a ${maxBpm})`}
            className="h-11 w-20 rounded-lg border border-border bg-bg px-1 text-center text-xl font-semibold tabular-nums text-text outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => setBpm(bpm + 1)}
            disabled={bpm >= maxBpm}
            aria-label="Aumentar BPM"
            className={STEP_BUTTON}
          >
            +
          </button>
        </div>
        <input
          type="range"
          min={minBpm}
          max={maxBpm}
          value={bpm}
          onChange={(event) => setBpm(Number(event.target.value))}
          aria-label="Andamento"
          className="mt-3 block w-full accent-primary"
        />
      </section>
      <section>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-text">
          Descobrir o andamento
          <FieldHelp label="Descobrir o andamento">
            Toque no botão várias vezes, no ritmo da música, e o andamento se ajusta sozinho.
          </FieldHelp>
        </h3>
        <button
          type="button"
          onClick={registerTap}
          className="h-11 w-full rounded-lg bg-border/60 px-3 text-sm font-medium text-text hover:bg-border"
        >
          Toque aqui no ritmo da música
        </button>
      </section>
      <section>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-text">
          Tempos por compasso
          <FieldHelp label="Tempos por compasso">
            O primeiro tempo de cada compasso soa mais forte. Com 1, todos soam iguais.
          </FieldHelp>
        </h3>
        <div
          className="grid grid-cols-8 rounded-lg bg-border/60 p-0.5"
          role="radiogroup"
          aria-label="Tempos por compasso"
        >
          {METRONOME_BEATS_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={beatsPerMeasure === option}
              onClick={() => setBeatsPerMeasure(option)}
              className={`h-9 rounded-md text-sm tabular-nums ${
                beatsPerMeasure === option
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-text hover:bg-border'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
