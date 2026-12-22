import { LeadBeatsHelp, PauseBehaviorHelp, PlayingHighlightHelp, ReaderSwitch } from '../ui';
import { Modal } from '@kairos/ui/Modal';
import type { PauseBehavior } from './useAutoAdvance';

/** Quantos tempos antes do fim da linha a tela pode passar. */
const LEAD_BEAT_CHOICES = [0, 1, 2, 3, 4, 6, 8];

const PAUSE_CHOICES: { value: PauseBehavior; label: string }[] = [
  { value: 'return', label: 'Voltar ao começo' },
  { value: 'stay', label: 'Ficar onde parou' },
];

type Props = {
  open: boolean;
  onClose: () => void;
  leadBeats: number;
  onLeadBeats: (beats: number) => void;
  /** Pintar na partitura o compasso que está tocando. */
  highlightPlaying: boolean;
  onHighlightPlaying: (on: boolean) => void;
  pauseBehavior: PauseBehavior;
  onPauseBehavior: (behavior: PauseBehavior) => void;
};

/** Configurações da rolagem automática. */
export function AutoScrollSettingsModal({
  open,
  onClose,
  leadBeats,
  onLeadBeats,
  highlightPlaying,
  onHighlightPlaying,
  pauseBehavior,
  onPauseBehavior,
}: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Rolagem automática">
      <div className="space-y-5">
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-text">
            Passar a linha antes do fim
            <LeadBeatsHelp />
          </h3>
          <div
            className="inline-flex flex-wrap rounded-lg bg-border/60 p-0.5"
            role="radiogroup"
            aria-label="Tempos de antecedência"
          >
            {LEAD_BEAT_CHOICES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={leadBeats === value}
                onClick={() => onLeadBeats(value)}
                className={`h-9 min-w-9 rounded-md px-2 text-sm tabular-nums ${
                  leadBeats === value ? 'bg-primary text-white shadow-sm' : 'text-text hover:bg-border'
                }`}
              >
                {value === 0 ? 'Nenhum' : value}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="mb-2 text-sm font-medium text-text">Enquanto toca</h3>
          <ReaderSwitch
            checked={highlightPlaying}
            onToggle={() => onHighlightPlaying(!highlightPlaying)}
            help={<PlayingHighlightHelp />}
          >
            Destacar o compasso atual
          </ReaderSwitch>
        </section>
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-text">
            Ao pausar
            <PauseBehaviorHelp />
          </h3>
          <div
            className="inline-flex flex-wrap rounded-lg bg-border/60 p-0.5"
            role="radiogroup"
            aria-label="Ao pausar"
          >
            {PAUSE_CHOICES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={pauseBehavior === value}
                onClick={() => onPauseBehavior(value)}
                className={`h-9 rounded-md px-3 text-sm ${
                  pauseBehavior === value
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-text hover:bg-border'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  );
}
