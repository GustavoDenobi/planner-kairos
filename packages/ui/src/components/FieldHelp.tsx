import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type FieldHelpProps = {
  /** Nome do campo, usado no rótulo acessível do botão ("Ajuda: …"). */
  label: string;
  children: ReactNode;
  className?: string;
  /** A ajuda traz uma demonstração animada: o badge ganha cor, para convidar a abrir. */
  demo?: boolean;
};

const VIEWPORT_MARGIN = 8;
const GAP = 6;

/**
 * Badge "?" ao lado do título de um campo. A explicação aparece num tooltip ao passar o
 * mouse, ao focar pelo teclado ou ao tocar (toque fixa o tooltip até tocar fora).
 * Use no lugar de textos de ajuda inline, para reduzir a informação visível de imediato.
 */
export function FieldHelp({ label, children, className = '', demo = false }: FieldHelpProps) {
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const open = hovered || focused || pinned;

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }

    function place() {
      const button = buttonRef.current;
      const tooltip = tooltipRef.current;
      if (!button || !tooltip) {
        return;
      }
      const anchor = button.getBoundingClientRect();
      const width = tooltip.offsetWidth;
      const height = tooltip.offsetHeight;
      const maxLeft = window.innerWidth - width - VIEWPORT_MARGIN;
      const left = Math.max(
        VIEWPORT_MARGIN,
        Math.min(anchor.left + anchor.width / 2 - width / 2, maxLeft),
      );
      const below = anchor.bottom + GAP;
      const fitsBelow = below + height <= window.innerHeight - VIEWPORT_MARGIN;
      const top = fitsBelow ? below : Math.max(VIEWPORT_MARGIN, anchor.top - GAP - height);
      setPosition({ top, left });
    }

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function close() {
      setPinned(false);
      setHovered(false);
      setFocused(false);
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || tooltipRef.current?.contains(target)) {
        return;
      }
      close();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Ajuda: ${label}`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') {
            setHovered(true);
          }
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') {
            setHovered(false);
          }
        }}
        onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
        onClick={(event) => {
          // Dentro de <label>, o clique não deve marcar o campo associado.
          event.preventDefault();
          event.stopPropagation();
          setPinned((current) => !current);
        }}
        className={`relative inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full align-middle text-[10px] font-semibold leading-none ${
          demo
            ? 'bg-primary text-white hover:opacity-90'
            : 'border border-border bg-bg text-muted hover:text-text'
        } after:absolute after:-inset-2 after:content-[''] ${className}`.trim()}
      >
        ?
      </button>
      {open &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            className="field-help-tooltip fixed z-[70] max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-xs font-normal leading-relaxed text-text shadow-lg"
            style={
              position
                ? { top: position.top, left: position.left }
                : { top: 0, left: 0, visibility: 'hidden' }
            }
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
