import { useRef } from 'react';
import { useBodyScrollLock } from '@/ui/components/useBodyScrollLock';
import type { PwaUpdateRect } from '@/ui/features/pwa/PwaUpdateContext';

type PwaUpdateModalProps = {
  builtAt: string | null;
  onUpdate: () => void;
  onDefer: (from: PwaUpdateRect | null) => void;
};

export function PwaUpdateModal({ builtAt, onUpdate, onDefer }: PwaUpdateModalProps) {
  useBodyScrollLock(true);
  const cardRef = useRef<HTMLDivElement>(null);

  const handleDefer = () => {
    const rect = cardRef.current?.getBoundingClientRect();
    onDefer(rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null);
  };

  return (
    <div
      data-modal-overlay
      className="fixed inset-x-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60"
      style={{
        paddingTop: 'max(1rem, var(--safe-area-top))',
        paddingRight: 'max(1rem, var(--safe-area-right))',
        paddingBottom: 'max(1rem, var(--safe-area-bottom))',
        paddingLeft: 'max(1rem, var(--safe-area-left))',
        top: 'var(--vv-offset-top)',
        height: 'var(--app-vh)',
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="pwa-update-title"
      aria-describedby="pwa-update-description"
    >
      <div ref={cardRef} className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-lg">
        <h2 id="pwa-update-title" className="text-lg font-semibold text-text">
          Nova versão disponível
        </h2>
        <p id="pwa-update-description" className="mt-2 text-sm text-muted">
          Uma atualização da plataforma está disponível. Atualize agora ou continue o que está fazendo e
          atualize depois pelo menu.
        </p>
        {builtAt ? (
          <p className="mt-2 text-xs text-muted">Versão publicada em {formatBuiltAt(builtAt)}.</p>
        ) : null}
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={handleDefer}
            className="flex-1 rounded-lg bg-bg px-4 py-2.5 text-sm font-medium text-text hover:bg-border"
          >
            Depois
          </button>
          <button
            type="button"
            onClick={onUpdate}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
          >
            Atualizar agora
          </button>
        </div>
      </div>
    </div>
  );
}

function formatBuiltAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${day} às ${time}`;
}
