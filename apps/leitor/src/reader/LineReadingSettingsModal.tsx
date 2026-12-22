import { MAX_LINE_STEP } from '@kairos/reader/ui';
import { Modal } from '@kairos/ui/Modal';

/** Tempos de antecipação do avanço automático que dá para escolher. */
export const LEAD_BEAT_CHOICES = [0, 1, 2, 3, 4, 6, 8];

type Props = {
  open: boolean;
  onClose: () => void;
  lineStep: number;
  onLineStep: (step: number) => void;
  leadBeats: number;
  onLeadBeats: (beats: number) => void;
};

const segment = (active: boolean) =>
  `h-9 min-w-9 rounded-md px-2 text-sm tabular-nums ${
    active ? 'bg-primary text-white shadow-sm' : 'text-text hover:bg-border'
  }`;

/** Configurações da leitura linha a linha, fora da barra para não poluí-la. */
export function LineReadingSettingsModal({
  open,
  onClose,
  lineStep,
  onLineStep,
  leadBeats,
  onLeadBeats,
}: Props) {
  const steps = Array.from({ length: MAX_LINE_STEP }, (_, index) => index + 1);
  return (
    <Modal open={open} onClose={onClose} title="Leitura linha a linha">
      <div className="space-y-5">
        <section>
          <h3 className="mb-1 text-sm font-medium text-text">Linhas por toque</h3>
          <p className="mb-2 text-xs text-muted">Quantas linhas cada deslizar ou toque avança.</p>
          <div className="inline-flex rounded-lg bg-border/60 p-0.5" role="radiogroup">
            {steps.map((step) => (
              <button
                key={step}
                type="button"
                role="radio"
                aria-checked={lineStep === step}
                onClick={() => onLineStep(step)}
                className={segment(lineStep === step)}
              >
                {step}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="mb-1 text-sm font-medium text-text">Antecipar o avanço automático</h3>
          <p className="mb-2 text-xs text-muted">
            Quantos tempos antes do fim da linha a tela já passa para a seguinte.
          </p>
          <div className="inline-flex flex-wrap rounded-lg bg-border/60 p-0.5" role="radiogroup">
            {LEAD_BEAT_CHOICES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={leadBeats === value}
                onClick={() => onLeadBeats(value)}
                className={segment(leadBeats === value)}
              >
                {value === 0 ? 'Nenhum' : value}
              </button>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  );
}
