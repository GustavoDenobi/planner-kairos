import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Modal } from '@kairos/ui/Modal';
import { PdfPageThumbnail } from '../render';
import type { PageSelection } from './useSystemProcessing';

const THUMBNAIL_WIDTH = 104;
/** Passar rolando por uma página não chega a desenhá-la. */
const DWELL_MS = 150;

const TOOL =
  'h-9 rounded-lg bg-border/60 px-3 text-sm font-medium text-text hover:bg-border disabled:opacity-50';

type Props = {
  pdf: PDFDocumentProxy;
  numPages: number;
  selection: PageSelection;
  adjustedPages: readonly number[];
  /** Primeiro item do Sumário: o que vem antes costuma ser capa e texto. */
  firstTocEntry: { label: string; pageNumber: number } | null;
  onCancel: () => void;
  onConfirm: (ignored: number[], keepAdjusted: boolean) => void;
};

/** Escolha das páginas com música, antes de processar. */
export function PageSelectionDialog({
  pdf,
  numPages,
  selection,
  adjustedPages,
  firstTocEntry,
  onCancel,
  onConfirm,
}: Props) {
  const [ignored, setIgnored] = useState<ReadonlySet<number>>(() => new Set(selection.ignored));
  /** Última página tocada: é a partir dela que se ignora uma sequência. */
  const [last, setLast] = useState<number | null>(null);
  const pages = Array.from({ length: numPages }, (_, index) => index + 1);
  const selected = numPages - ignored.size;
  const [keepAdjusted, setKeepAdjusted] = useState(true);
  const lost = adjustedPages.filter((page) => !keepAdjusted || ignored.has(page)).length;
  const beforeToc = firstTocEntry ? firstTocEntry.pageNumber - 1 : 0;
  const offerToc = pages.slice(0, Math.max(0, beforeToc)).some((page) => !ignored.has(page));

  const toggle = (page: number) => {
    const next = new Set(ignored);
    if (!next.delete(page)) next.add(page);
    setIgnored(next);
    setLast(page);
  };
  const ignoreRange = (from: number, to: number) =>
    setIgnored(new Set([...ignored, ...pages.filter((page) => page >= from && page <= to)]));

  return (
    <Modal open size="lg" closable={false} onClose={onCancel} title="Quais páginas têm música?">
      <p className="text-sm text-muted">
        Toque para desmarcar as que devem ser ignoradas, como capa, índice e textos.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {offerToc && firstTocEntry ? (
          <button
            type="button"
            onClick={() => ignoreRange(1, beforeToc)}
            title={`O Sumário começa em "${firstTocEntry.label}", na página ${firstTocEntry.pageNumber}`}
            className={TOOL}
          >
            {beforeToc === 1 ? 'Ignorar a página 1' : `Ignorar páginas 1 a ${beforeToc}`} (antes do
            Sumário)
          </button>
        ) : null}
        {last !== null ? (
          <>
            <button type="button" onClick={() => ignoreRange(1, last)} className={TOOL}>
              Ignorar até a {last}
            </button>
            <button type="button" onClick={() => ignoreRange(last, numPages)} className={TOOL}>
              Ignorar da {last} em diante
            </button>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => setIgnored(new Set())}
          disabled={ignored.size === 0}
          className={TOOL}
        >
          Marcar todas
        </button>
      </div>
      <div className="mt-3 grid max-h-[50vh] grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2 overflow-y-auto overscroll-contain">
        {pages.map((page) => (
          <PageCard
            key={page}
            pdf={pdf}
            page={page}
            ignored={ignored.has(page)}
            onToggle={() => toggle(page)}
          />
        ))}
      </div>
      {selection.again && adjustedPages.length > 0 ? (
        <label className="mt-3 flex items-start gap-2 text-sm text-text">
          <input
            type="checkbox"
            checked={keepAdjusted}
            onChange={(event) => setKeepAdjusted(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-primary"
          />
          {adjustedPages.length === 1
            ? 'Manter os ajustes da página que já foi ajustada à mão'
            : `Manter os ajustes das ${adjustedPages.length} páginas que já foram ajustadas à mão`}
        </label>
      ) : null}
      {lost > 0 ? (
        <p className="mt-3 rounded-lg bg-red-600 px-3 py-2 text-sm text-white">
          {lost === 1
            ? 'Uma página ajustada à mão perderá os ajustes.'
            : `${lost} páginas ajustadas à mão perderão os ajustes.`}
        </p>
      ) : null}
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-lg bg-border/60 px-4 text-sm font-medium text-text hover:bg-border"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => onConfirm([...ignored], keepAdjusted)}
          disabled={selected === 0}
          className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          Processar {selected} de {numPages} {numPages === 1 ? 'página' : 'páginas'}
        </button>
      </div>
    </Modal>
  );
}

function PageCard({
  pdf,
  page,
  ignored,
  onToggle,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  ignored: boolean;
  onToggle: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  // Desenhar custa: só as páginas que aparecem na janela.
  useEffect(() => {
    const element = ref.current;
    if (!element || visible) return;
    let timer = 0;
    const observer = new IntersectionObserver((entries) => {
      window.clearTimeout(timer);
      if (entries[entries.length - 1]?.isIntersecting) {
        timer = window.setTimeout(() => setVisible(true), DWELL_MS);
      }
    });
    observer.observe(element);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [visible]);

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={!ignored}
      aria-label={`Página ${page}${ignored ? ', ignorada' : ''}`}
      onClick={onToggle}
      className={`flex flex-col items-center gap-1 rounded-lg p-2 text-xs font-medium ${
        ignored ? 'bg-border/60 text-muted' : 'bg-primary text-white'
      }`}
    >
      <span
        className={`flex min-h-36 items-center overflow-hidden rounded bg-white ${ignored ? 'opacity-30' : ''}`}
        style={{ width: THUMBNAIL_WIDTH }}
      >
        {visible ? (
          <PdfPageThumbnail pdf={pdf} pageNumber={page} maxWidth={THUMBNAIL_WIDTH} />
        ) : null}
      </span>
      {ignored ? `${page} · Ignorada` : page}
    </button>
  );
}
