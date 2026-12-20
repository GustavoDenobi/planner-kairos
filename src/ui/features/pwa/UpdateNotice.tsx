import { IconX } from '@kairos/ui/icons';

type UpdateNoticeProps = {
  message: string | null;
  actionLabel: string;
  onAction: () => void;
  /** Só no leitor: fica abaixo do cabeçalho, longe dos botões do centro, e dá para fechar. */
  onDismiss?: () => void;
};

/** Aviso de dados novos: flutua no topo sem empurrar a tela e espera o usuário. */
export function UpdateNotice({
  message,
  actionLabel,
  onAction,
  onDismiss,
}: UpdateNoticeProps) {
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 top-[calc(var(--app-header-offset)+0.5rem)] z-40 flex justify-center px-4 ${
        onDismiss ? 'md:justify-end' : 'md:top-4'
      }`}
    >
      {message && (
        <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-primary py-2 pl-4 pr-2 text-sm text-white shadow-lg">
          <p className="min-w-0">{message}</p>
          <button
            type="button"
            onClick={onAction}
            className="shrink-0 rounded-lg bg-white px-3 py-1.5 font-semibold text-primary hover:bg-white/90 dark:text-blue-700"
          >
            {actionLabel}
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar aviso"
              className="shrink-0 rounded-lg p-1.5 hover:bg-white/20"
            >
              <IconX className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
