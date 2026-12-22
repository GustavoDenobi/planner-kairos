import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScoreAnnotation } from '../format';
import { detectPageSystems } from '../render';
import type { ScoreReaderController } from '../ui';
import { packSystems, type PackedSystem } from './system-map';
import type { MeasureLayoutController } from './useMeasureLayout';

export type ProcessingState =
  | { phase: 'running'; done: number; total: number }
  /** `failedPages` não puderam ser lidas; `saveError`: vale na tela, mas não foi gravado. */
  | { phase: 'done'; failedPages: number[]; saveError: string | null }
  | { phase: 'failed' };

/** Com a rede ruim, a cópia do aparelho já está gravada: não prende a tela esperando o envio. */
const MAX_SAVE_WAIT_MS = 8000;

/** Até este tamanho quase nunca há página a ignorar: o primeiro uso processa direto. */
const MAX_PAGES_WITHOUT_SELECTION = 3;

/** A escolha das páginas, aberta. */
export type PageSelection = {
  /** Como a escolha começa. */
  ignored: number[];
  /** Reprocessando: dá para escolher se os ajustes à mão ficam. */
  again: boolean;
};

/** Pedido que descarta os ajustes à mão de uma página: confirma antes. */
export type PageConfirmation = { page: number; action: 'ignore' | 'reprocess' };

type Options<T extends ScoreAnnotation> = {
  reader: ScoreReaderController<T>;
  layout: MeasureLayoutController;
};

/**
 * Processamento do PDF (achar sistemas e barras), só quando o usuário pede:
 * na primeira vez em que quer ler linha a linha ou ajustar os compassos, e
 * depois ao reprocessar. Nada é gravado antes de terminar; cancelar descarta tudo.
 */
export function useSystemProcessing<T extends ScoreAnnotation>({ reader, layout }: Options<T>) {
  const { pdf, numPages, canEditLines, systemsReady, lineModeRequested } = reader;
  const { cancelLineMode, resumeLineMode } = reader;
  const { adjustedPages, ignoredPages, setProcessed, systemMap } = layout;
  const [state, setState] = useState<ProcessingState | null>(null);
  const [selection, setSelection] = useState<PageSelection | null>(null);
  const [confirming, setConfirming] = useState<PageConfirmation | null>(null);
  /** A execução atual; trocar o objeto cancela a anterior. */
  const running = useRef<object | null>(null);
  /** Repete o último pedido, depois de uma falha. */
  const last = useRef<Parameters<typeof run> | null>(null);

  const run = useCallback(
    async (
      pages: number[],
      resetPages: ReadonlySet<number>,
      ignored: readonly number[] = [],
    ): Promise<void> => {
      if (!pdf) return;
      const token = {};
      running.current = token;
      last.current = [pages, resetPages, ignored];
      setState({ phase: 'running', done: 0, total: pages.length });
      const processed = new Map<number, PackedSystem[] | null>(
        ignored.map((page) => [page, null]),
      );
      const failedPages: number[] = [];
      for (const [index, page] of pages.entries()) {
        try {
          processed.set(page, packSystems(await detectPageSystems(pdf, page)));
        } catch {
          failedPages.push(page);
          // Reprocessando, o resultado anterior continua valendo.
          if (!systemMap.has(page)) processed.set(page, []);
        }
        if (running.current !== token) return;
        setState({ phase: 'running', done: index + 1, total: pages.length });
      }
      if (failedPages.length === pages.length) {
        running.current = null;
        setState({ phase: 'failed' });
        return;
      }
      const failure = await Promise.race([
        setProcessed(processed, new Set([...resetPages].filter((page) => !failedPages.includes(page)))),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), MAX_SAVE_WAIT_MS)),
      ]);
      if (running.current !== token) return;
      running.current = null;
      setState(
        failure?.restored
          ? { phase: 'failed' }
          : { phase: 'done', failedPages, saveError: failure?.message ?? null },
      );
    },
    [pdf, setProcessed, systemMap],
  );

  const cancel = useCallback(() => {
    running.current = null;
    setState(null);
    setSelection(null);
    setConfirming(null);
    cancelLineMode();
  }, [cancelLineMode]);

  // Outro documento, ou o leitor fechou: o que estava em andamento não serve mais.
  useEffect(() => cancel, [cancel, pdf]);

  // Primeiro uso neste arquivo: escolhe as páginas (se forem várias) e processa,
  // mantendo o que já foi ajustado à mão.
  const started = useRef(false);
  useEffect(() => {
    if (!lineModeRequested) {
      started.current = false;
    } else if (!started.current && !systemsReady && canEditLines) {
      // Uma vez por pedido: uma falha espera o usuário tentar de novo.
      started.current = true;
      if (numPages > MAX_PAGES_WITHOUT_SELECTION) {
        setSelection({ ignored: ignoredPages, again: false });
      } else {
        void run(
          Array.from({ length: numPages }, (_, index) => index + 1),
          new Set(),
        );
      }
    }
  }, [canEditLines, ignoredPages, lineModeRequested, numPages, run, systemsReady]);

  const applyToPage = ({ page, action }: PageConfirmation) => {
    setConfirming(null);
    if (action === 'reprocess') void run([page], new Set([page]));
    else void setProcessed(new Map([[page, null]]), new Set([page]));
  };
  const requestForPage = (request: PageConfirmation) => {
    if (adjustedPages.includes(request.page)) setConfirming(request);
    else applyToPage(request);
  };

  return {
    state,
    /** Falta processar e quem pediu não pode fazer isso. */
    unavailable: lineModeRequested && !canEditLines,
    adjustedPages,
    /** O arquivo todo: abre a escolha das páginas, como ficou da última vez. */
    reprocessFile: () => setSelection({ ignored: ignoredPages, again: true }),
    /** Só uma página; os ajustes dela caem, então pergunta antes se houver. */
    reprocessPage: (page: number) => requestForPage({ page, action: 'reprocess' }),
    selection,
    confirmSelection: (ignored: number[], keepAdjusted: boolean) => {
      if (!selection) return;
      const skipped = new Set(ignored);
      setSelection(null);
      void run(
        Array.from({ length: numPages }, (_, index) => index + 1).filter(
          (page) => !skipped.has(page),
        ),
        new Set([...ignored, ...(keepAdjusted ? [] : adjustedPages)]),
        ignored,
      );
    },
    ignoredPages,
    confirming,
    /** Tira a página da leitura por compassos; se tiver ajustes, pergunta antes. */
    ignorePage: (page: number) => requestForPage({ page, action: 'ignore' }),
    confirm: () => {
      if (confirming) applyToPage(confirming);
    },
    cancelConfirm: () => setConfirming(null),
    retry: () => {
      if (last.current) void run(...last.current);
    },
    cancel,
    /** OK na mensagem de sucesso: segue para o que tinha sido pedido. */
    finish: () => {
      setState(null);
      if (lineModeRequested) resumeLineMode();
    },
  };
}

export type SystemProcessingController = ReturnType<typeof useSystemProcessing>;
