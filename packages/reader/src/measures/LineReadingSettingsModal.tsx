import { MAX_LINE_STEP } from '../ui';
import { Modal } from '@kairos/ui/Modal';

type Props = {
  open: boolean;
  onClose: () => void;
  lineStep: number;
  onLineStep: (step: number) => void;
  /** Procurar de novo as linhas e os compassos; só para quem pode. */
  onReprocess?: () => void;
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
  onReprocess,
}: Props) {
  const steps = Array.from({ length: MAX_LINE_STEP }, (_, index) => index + 1);
  return (
    <Modal open={open} onClose={onClose} title="Leitura linha a linha">
      <div className="space-y-5">
        <section>
          <h3 className="mb-1 text-sm font-medium text-text">Linhas por toque</h3>
          <p className="mb-2 text-xs text-muted">Quantas linhas cada deslize (ou toque no pedal) passa.</p>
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
        {onReprocess ? (
          <section>
            <h3 className="mb-1 text-sm font-medium text-text">Linhas e compassos</h3>
            <p className="mb-2 text-xs text-muted">
              Procura tudo de novo no arquivo. Antes, você escolhe as páginas.
            </p>
            <button
              type="button"
              onClick={onReprocess}
              className="h-9 rounded-lg bg-border/60 px-3 text-sm font-medium text-text hover:bg-border"
            >
              Reprocessar
            </button>
          </section>
        ) : null}
      </div>
    </Modal>
  );
}
