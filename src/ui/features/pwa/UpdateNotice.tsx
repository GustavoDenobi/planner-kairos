type UpdateNoticeProps = {
  message: string | null;
  actionLabel: string;
  onAction: () => void;
};

/** Aviso de dados novos: flutua no topo sem empurrar a tela e espera o usuário. */
export function UpdateNotice({ message, actionLabel, onAction }: UpdateNoticeProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(var(--app-header-offset)+0.5rem)] z-40 flex justify-center px-4 md:top-4"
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
        </div>
      )}
    </div>
  );
}
