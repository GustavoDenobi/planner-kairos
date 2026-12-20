import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  checkConnection,
  getLastServerContact,
  type ConnectionStatus,
} from '@/application/offline/connection';
import { useOffline } from '@/ui/app/AppServicesContext';
import { useConnectionStatus } from './useOnlineStatus';

const LABELS: Record<ConnectionStatus, string> = {
  online: 'Conectado',
  connecting: 'Conectando…',
  offline: 'Sem conexão',
};

const DESCRIPTIONS: Record<ConnectionStatus, string> = {
  online: 'O servidor está respondendo.',
  connecting: 'Mostrando o que está salvo neste aparelho.',
  offline: 'Mostrando o que está salvo neste aparelho. Alguns conteúdos podem não abrir.',
};

const DOT_CLASSES: Record<ConnectionStatus, string> = {
  online: 'bg-green-500',
  connecting: 'bg-amber-500 animate-pulse motion-reduce:animate-none',
  offline: 'bg-gray-400 dark:bg-gray-500',
};

const PANEL_WIDTH = 256;
const MARGIN = 8;

function formatLastContact(timestamp: number | null): string {
  if (!timestamp) {
    return 'Ainda sem contato com o servidor';
  }
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) {
    return `Última conexão: hoje, ${time}`;
  }
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `Última conexão: ${day}, ${time}`;
}

function formatPending(count: number): string {
  if (count === 0) {
    return 'Nenhuma alteração para enviar';
  }
  return count === 1 ? '1 alteração para enviar' : `${count} alterações para enviar`;
}

/** Círculo de conexão. Ao tocar, explica o estado por extenso (a cor sozinha não basta). */
export function ConnectionIndicator({ className = '' }: { className?: string }) {
  const status = useConnectionStatus();
  const offline = useOffline();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    void offline
      .countPendingChanges()
      .then((count) => {
        if (active) {
          setPending(count);
        }
      })
      .catch(() => {
        if (active) {
          setPending(null);
        }
      });
    return () => {
      active = false;
    };
  }, [open, offline, status]);

  // Em portal: o cabeçalho do leitor e a barra lateral cortariam o painel.
  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    function place() {
      const anchor = buttonRef.current?.getBoundingClientRect();
      if (!anchor) {
        return;
      }
      const height = panelRef.current?.offsetHeight ?? 0;
      const below = anchor.bottom + MARGIN;
      const fitsBelow = below + height + MARGIN <= window.innerHeight;
      setPosition({
        left: Math.max(
          MARGIN,
          Math.min(anchor.right - PANEL_WIDTH, window.innerWidth - PANEL_WIDTH - MARGIN),
        ),
        top: fitsBelow ? below : Math.max(MARGIN, anchor.top - height - MARGIN),
      });
    }
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, status, pending]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handlePointer(event: PointerEvent) {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        title={LABELS[status]}
        aria-label={`Conexão: ${LABELS[status]}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-bg ${className}`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${DOT_CLASSES[status]}`} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label="Conexão"
            className="fixed z-[100] rounded-xl border border-border bg-surface p-4 text-left shadow-lg"
            style={{
              width: PANEL_WIDTH,
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              visibility: position ? 'visible' : 'hidden',
            }}
          >
            <p className="flex items-center gap-2 text-sm font-semibold text-text" role="status">
              <span className={`h-2.5 w-2.5 rounded-full ${DOT_CLASSES[status]}`} aria-hidden />
              {LABELS[status]}
            </p>
            <p className="mt-1 text-sm text-muted">{DESCRIPTIONS[status]}</p>
            <p className="mt-3 text-xs text-muted">{formatLastContact(getLastServerContact())}</p>
            {pending !== null && (
              <p className="mt-1 text-xs text-muted">{formatPending(pending)}</p>
            )}
            {status !== 'online' && (
              <button
                type="button"
                onClick={() => void checkConnection({ announce: true })}
                disabled={status === 'connecting'}
                className="mt-3 w-full rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                Tentar agora
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
