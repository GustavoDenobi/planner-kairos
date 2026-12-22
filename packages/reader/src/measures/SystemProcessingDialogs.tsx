import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { Modal } from '@kairos/ui/Modal';
import { PageSelectionDialog } from './PageSelectionDialog';
import type { SystemProcessingController } from './useSystemProcessing';

const PRIMARY =
  'h-10 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:opacity-90';
const SECONDARY =
  'h-10 rounded-lg bg-border/60 px-4 text-sm font-medium text-text hover:bg-border';

const pagesText = (pages: readonly number[]) =>
  pages.length === 1 ? `a página ${pages[0]}` : `as páginas ${pages.join(', ')}`;

type Props = {
  processing: SystemProcessingController;
  pdf: PDFDocumentProxy | null;
  numPages: number;
  firstTocEntry: { label: string; pageNumber: number } | null;
  /** Quem pode processar, para dizer a quem não pode. */
  whoCanProcess?: string;
};

/** Janelas do processamento: progresso, resultado, aviso, escolha das páginas e confirmação. */
export function SystemProcessingDialogs({
  processing,
  pdf,
  numPages,
  firstTocEntry,
  whoCanProcess,
}: Props) {
  const { state } = processing;
  if (processing.unavailable) {
    return (
      <Modal open closable={false} onClose={processing.cancel} title="Ainda não disponível">
        <p className="text-sm text-text">
          A leitura linha a linha precisa que esta partitura seja processada antes, e isso ainda
          não foi feito.
        </p>
        {whoCanProcess ? (
          <p className="mt-2 text-sm text-muted">Quem pode processar: {whoCanProcess}.</p>
        ) : null}
        <div className="mt-5 flex justify-end">
          <button type="button" autoFocus onClick={processing.cancel} className={PRIMARY}>
            OK
          </button>
        </div>
      </Modal>
    );
  }
  if (state?.phase === 'running') {
    const percent = Math.round((state.done / state.total) * 100);
    return (
      <Modal open closable={false} onClose={processing.cancel} title="Processando a partitura">
        <p className="text-sm text-muted">Procurando as linhas e os compassos de cada página.</p>
        <div
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-border"
          role="progressbar"
          aria-label="Processamento da partitura"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-2 text-sm tabular-nums text-text">
          {state.done < state.total
            ? `${state.done} de ${state.total} ${state.total === 1 ? 'página' : 'páginas'}`
            : 'Salvando o resultado…'}
        </p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={processing.cancel}
            disabled={state.done === state.total}
            className={`${SECONDARY} disabled:opacity-50`}
          >
            Cancelar
          </button>
        </div>
      </Modal>
    );
  }
  if (state?.phase === 'done') {
    return (
      <Modal open closable={false} onClose={processing.finish} title="Partitura processada">
        <p className="text-sm text-text">
          {state.saveError ??
            'As linhas e os compassos foram encontrados e o resultado ficou salvo.'}
        </p>
        {state.failedPages.length > 0 ? (
          <p className="mt-2 text-sm text-text">
            Não foi possível ler {pagesText(state.failedPages)}. Tente reprocessar ou marque as
            linhas à mão em Compassos.
          </p>
        ) : null}
        <div className="mt-5 flex justify-end">
          <button type="button" autoFocus onClick={processing.finish} className={PRIMARY}>
            OK
          </button>
        </div>
      </Modal>
    );
  }
  if (state?.phase === 'failed') {
    return (
      <Modal open closable={false} onClose={processing.cancel} title="Não foi possível processar">
        <p className="text-sm text-text">Nada foi alterado. Tente de novo em instantes.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={processing.cancel} className={SECONDARY}>
            Fechar
          </button>
          <button type="button" autoFocus onClick={processing.retry} className={PRIMARY}>
            Tentar de novo
          </button>
        </div>
      </Modal>
    );
  }
  if (processing.selection && pdf) {
    return (
      <PageSelectionDialog
        pdf={pdf}
        numPages={numPages}
        selection={processing.selection}
        adjustedPages={processing.adjustedPages}
        firstTocEntry={firstTocEntry}
        onCancel={processing.cancel}
        onConfirm={processing.confirmSelection}
      />
    );
  }
  if (processing.confirming) {
    const { page, action } = processing.confirming;
    return (
      <ConfirmModal
        open
        title={`${action === 'ignore' ? 'Ignorar' : 'Reprocessar'} a página ${page}?`}
        message="Os ajustes feitos à mão nesta página (divisões, barras, andamentos e saltos) serão descartados."
        confirmLabel={action === 'ignore' ? 'Ignorar página' : 'Reprocessar página'}
        onClose={processing.cancelConfirm}
        onConfirm={processing.confirm}
      />
    );
  }
  return null;
}
