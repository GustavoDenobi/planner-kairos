import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { IconLoader } from '@/ui/components/icons';
import {
  PWA_UPDATE_TARGET_ATTR,
  usePwaUpdate,
  type PwaUpdateRect,
} from '@/ui/features/pwa/PwaUpdateContext';
import { PwaUpdateModal } from '@/ui/features/pwa/PwaUpdateModal';

const FLIGHT_MS = 550;

/** Leitores de partitura: o aviso espera o usuário sair para não interromper a leitura. */
function isViewerPath(pathname: string): boolean {
  return /\/repertorio\/[^/]+\/arquivo\/[^/]+/.test(pathname) || /\/setlist\/[^/]+\/[^/]+/.test(pathname);
}

/** Aviso de nova versão, a animação até o menu e a tela "Atualizando". Fica dentro do roteador. */
export function PwaUpdatePrompt() {
  const { needsRefresh, deferred, updating, newVersionBuiltAt, deferredFrom, update, defer, clearDeferredFrom } =
    usePwaUpdate();
  const { pathname } = useLocation();

  if (updating) {
    return <PwaUpdatingScreen />;
  }

  return (
    <>
      {needsRefresh && !deferred && !isViewerPath(pathname) ? (
        <PwaUpdateModal builtAt={newVersionBuiltAt} onUpdate={update} onDefer={defer} />
      ) : null}
      {deferredFrom ? <PwaUpdateFlight from={deferredFrom} onDone={clearDeferredFrom} /> : null}
    </>
  );
}

function PwaUpdatingScreen() {
  return (
    <div
      className="fixed inset-0 z-[110] flex flex-col items-center justify-center gap-3 bg-bg/95"
      role="status"
      aria-live="polite"
    >
      <IconLoader className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm font-medium text-text">Atualizando…</p>
    </div>
  );
}

function findVisibleTarget(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(`[${PWA_UPDATE_TARGET_ATTR}]`);
  for (const element of candidates) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return element;
    }
  }
  return null;
}

/** Cópia do cartão do aviso que encolhe e voa até o item no menu (ou o banner sobre a barra). */
function PwaUpdateFlight({ from, onDone }: { from: PwaUpdateRect; onDone: () => void }) {
  const ghostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const ghost = ghostRef.current;
    const target = findVisibleTarget();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!ghost || reducedMotion || typeof ghost.animate !== 'function') {
      onDone();
      return;
    }

    const to = target?.getBoundingClientRect();
    const end = to
      ? {
          transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`,
          opacity: 0.4,
        }
      : { transform: 'scale(0.6)', opacity: 0 };

    target?.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }],
      { duration: FLIGHT_MS + 150, easing: 'ease-out' },
    );
    const animation = ghost.animate([{ transform: 'none', opacity: 1, borderRadius: '0.75rem' }, end], {
      duration: FLIGHT_MS,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: 'forwards',
    });
    animation.onfinish = onDone;
    return () => animation.cancel();
  }, [from, onDone]);

  return (
    <div
      ref={ghostRef}
      aria-hidden
      className="pointer-events-none fixed z-[100] overflow-hidden rounded-xl border border-border bg-surface p-6 shadow-lg"
      style={{ top: from.top, left: from.left, width: from.width, height: from.height, transformOrigin: 'top left' }}
    >
      <p className="text-lg font-semibold text-text">Nova versão disponível</p>
    </div>
  );
}
