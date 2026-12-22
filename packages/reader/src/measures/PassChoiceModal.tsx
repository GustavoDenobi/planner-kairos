import { Modal } from '@kairos/ui/Modal';
import type { MeasurePosition as MeasureRef } from '../render';

/** Um compasso que toca mais de uma vez: de qual passada começar. */
export type PassChoice = {
  measure: MeasureRef;
  number: number | null;
  options: { step: number; pass: number; detail: string | null }[];
};

type Props = {
  choice: PassChoice | null;
  onClose: () => void;
  onChoose: (step: number) => void;
};

/** Pergunta em qual repetição entrar ao começar num compasso que repete. */
export function PassChoiceModal({ choice, onClose, onChoose }: Props) {
  return (
    <Modal
      open={choice !== null}
      onClose={onClose}
      title={`Começar no compasso ${choice?.number ?? '?'}`}
    >
      <p className="mb-3 text-sm text-muted">
        Este compasso toca mais de uma vez. Em qual delas começar?
      </p>
      <div className="flex flex-col gap-2">
        {choice?.options.map((option) => (
          <button
            key={option.step}
            type="button"
            onClick={() => onChoose(option.step)}
            className="flex h-11 items-center gap-2 rounded-lg bg-border/60 px-3 text-left text-sm text-text hover:bg-border"
          >
            <span className="font-semibold">{option.pass}ª vez</span>
            {option.detail ? <span className="text-muted">{option.detail}</span> : null}
          </button>
        ))}
      </div>
    </Modal>
  );
}
