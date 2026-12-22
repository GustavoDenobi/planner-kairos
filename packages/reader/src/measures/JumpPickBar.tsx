import { JumpsHelp } from '../ui';

type Props = {
  fromNumber: number | null;
  pass: number;
  onPass: (pass: number) => void;
  onEnd: () => void;
  onCancel: () => void;
};

/**
 * Enquanto se escolhe o destino de um salto: a vez em que ele acontece e as
 * saídas (Fim, Cancelar). O destino é tocado direto na partitura.
 */
export function JumpPickBar({ fromNumber, pass, onPass, onEnd, onCancel }: Props) {
  const chip = (active: boolean) =>
    `h-8 min-w-9 rounded-md px-2 text-xs ${
      active ? 'bg-primary text-white' : 'bg-border/60 text-text hover:bg-border'
    }`;
  return (
    <div
      data-reader-overlay
      className="fixed inset-x-0 bottom-3 z-[55] mx-auto flex w-max max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm text-text shadow-xl"
      role="status"
    >
      <span className="font-medium">
        Salto do c. {fromNumber ?? '?'} na
      </span>
      <div className="flex gap-1" role="radiogroup" aria-label="Em que vez o salto acontece">
        {[1, 2, 3, 4].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={pass === value}
            className={chip(pass === value)}
            onClick={() => onPass(value)}
          >
            {value}ª
          </button>
        ))}
      </div>
      <span className="text-muted">vez: toque no compasso de destino</span>
      <JumpsHelp />
      <button type="button" className={chip(false)} onClick={onEnd}>
        Fim (Fine)
      </button>
      <button type="button" className={chip(false)} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
