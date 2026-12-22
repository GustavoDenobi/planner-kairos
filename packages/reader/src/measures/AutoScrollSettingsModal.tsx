import { Modal } from '@kairos/ui/Modal';

/** Quantos tempos antes do fim da linha a tela pode passar. */
const LEAD_BEAT_CHOICES = [0, 1, 2, 3, 4, 6, 8];

type Props = {
  open: boolean;
  onClose: () => void;
  leadBeats: number;
  onLeadBeats: (beats: number) => void;
  /** Compasso escolhido para começar; null: do início da peça. */
  startLabel: string | number | null;
  onClearStart: () => void;
};

/** Configurações da rolagem automática. */
export function AutoScrollSettingsModal({
  open,
  onClose,
  leadBeats,
  onLeadBeats,
  startLabel,
  onClearStart,
}: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Rolagem automática">
      <div className="space-y-5">
        <section>
          <h3 className="mb-1 text-sm font-medium text-text">Passar a linha antes do fim</h3>
          <p className="mb-2 text-xs text-muted">
            Quantos tempos antes de a linha acabar a próxima já aparece, para você ler adiante.
          </p>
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
          <h3 className="mb-1 text-sm font-medium text-text">Onde começa</h3>
          <p className="mb-2 text-xs text-muted">
            Para mudar, feche esta janela e toque num compasso da partitura com a rolagem ligada e o
            metrônomo parado.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-text">
              {startLabel === null ? 'No início da peça' : `No compasso ${startLabel}`}
            </span>
            {startLabel !== null ? (
              <button
                type="button"
                onClick={onClearStart}
                className="h-9 rounded-lg bg-border/60 px-3 text-sm font-medium text-text hover:bg-border"
              >
                Voltar ao início
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </Modal>
  );
}
