import type { AnnotationSaveProgress } from "../annotations";

/** Bloqueia a tela enquanto as anotações são gravadas na saída. */
export function AnnotationSavingDialog({
  progress: { completed, total },
}: {
  progress: AnnotationSaveProgress;
}) {
  const known = total > 0;
  const percent =
    completed >= total ? 100 : Math.max(8, Math.round((completed / total) * 100));
  return (
    <div
      className="fixed inset-x-0 z-50 flex items-center justify-center p-4"
      style={{
        top: "var(--vv-offset-top, 0px)",
        height: "var(--app-vh, 100dvh)",
      }}
    >
      <div className="absolute inset-0 bg-black/50" />
      <div
        className="relative w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="annotation-saving-title"
      >
        <h2
          id="annotation-saving-title"
          className="mb-4 text-lg font-semibold text-text"
        >
          Salvando anotações
        </h2>
        <p className="text-sm text-muted">
          As alterações estão sendo gravadas. Aguarde um instante.
        </p>
        <div
          className="relative mt-4 h-2 overflow-hidden rounded-full bg-primary/20"
          role="progressbar"
          aria-label="Progresso da gravação"
          aria-valuemin={0}
          aria-valuemax={known ? total : undefined}
          aria-valuenow={known ? completed : undefined}
        >
          <div
            className={`h-full rounded-full bg-primary transition-[width] duration-200 ${
              known ? "" : "animate-pulse"
            }`}
            style={{ width: known ? `${percent}%` : "100%" }}
          />
        </div>
      </div>
    </div>
  );
}
