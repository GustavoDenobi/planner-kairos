import { useEffect, useMemo, useState } from 'react';
import type * as pdfjs from 'pdfjs-dist';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type { AiSuggestionError } from '@/application/ports';
import {
  normalizePartSplitSegments,
  partSplitUncoveredPages,
  validatePartSplitSegments,
} from '@/domain/repertoire';
import type { PartSplitError, PartSplitSegment, PieceFileWithLinks } from '@/domain/repertoire';
import type { Result } from '@/domain/shared';
import { Modal } from '@/ui/components/Modal';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { PartSelect, type PartSelectOption } from '@/ui/components/PartSelect';
import { IconPlus, IconSparkles, IconTrash } from '@/ui/components/icons';
import { PdfPageThumbnail } from '@/ui/features/repertoire/PdfPageThumbnail';
import {
  AI_ANALYSIS_COST_NOTE,
  aiSuggestionErrorMessage,
} from '@/ui/features/repertoire/ai-suggestion-labels';

export type PartSplitProgress = { done: number; total: number };

type PartSplitModalProps = {
  open: boolean;
  file: PieceFileWithLinks | null;
  parts: PartWithDivisions[];
  onClose: () => void;
  /** Abre o PDF (para contar páginas e mostrar miniaturas). */
  loadPdf: (file: PieceFileWithLinks) => Promise<pdfjs.PDFDocumentProxy>;
  onSuggest: (file: PieceFileWithLinks) => Promise<Result<PartSplitSegment[], AiSuggestionError>>;
  /** Recorta e envia os arquivos; devolve a mensagem de erro, ou null quando deu certo. */
  onSplit: (
    file: PieceFileWithLinks,
    input: { segments: PartSplitSegment[]; pageCount: number; removeSource: boolean },
    onProgress: (progress: PartSplitProgress) => void,
  ) => Promise<string | null>;
};

type Row = PartSplitSegment & { key: string };

const SPLIT_ERRORS: Record<PartSplitError, string> = {
  no_segments: 'Inclua pelo menos um trecho.',
  empty_label: 'Dê um nome a cada trecho.',
  invalid_range: 'Confira as páginas: cada trecho precisa começar e terminar dentro do PDF.',
  overlapping_ranges: 'Dois trechos usam a mesma página. Ajuste as páginas para não se sobreporem.',
  single_segment_whole_file:
    'Com um só trecho cobrindo o PDF inteiro não há o que separar. Edite o arquivo para ligá-lo a uma parte.',
};

const inputClass = 'w-full rounded-lg border border-border bg-bg px-2 py-1.5 text-sm';

function partOptionId(partId: string | null, divisionId: string | null): string {
  return partId ? `${partId}|${divisionId ?? ''}` : '';
}

function buildPartOptions(parts: PartWithDivisions[]): PartSelectOption[] {
  const options: PartSelectOption[] = [];
  for (const part of parts) {
    options.push({ id: partOptionId(part.id, null), name: part.name });
    for (const division of part.divisions) {
      options.push({ id: partOptionId(part.id, division.id), name: `${part.name} › ${division.name}` });
    }
  }
  return options;
}

function formatPages(pages: number[]): string {
  const ranges: string[] = [];
  let start = pages[0];
  for (let index = 1; index <= pages.length; index += 1) {
    const page = pages[index];
    if (page !== pages[index - 1] + 1) {
      const end = pages[index - 1];
      ranges.push(start === end ? String(start) : `${start}–${end}`);
      start = page;
    }
  }
  return ranges.join(', ');
}

let rowCounter = 0;
function toRows(segments: PartSplitSegment[]): Row[] {
  return segments.map((segment) => ({ ...segment, key: `row-${(rowCounter += 1)}` }));
}

export function PartSplitModal({
  open,
  file,
  parts,
  onClose,
  loadPdf,
  onSuggest,
  onSplit,
}: PartSplitModalProps) {
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [removeSource, setRemoveSource] = useState(false);
  const [progress, setProgress] = useState<PartSplitProgress | null>(null);
  const [splitting, setSplitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const partOptions = useMemo(() => buildPartOptions(parts), [parts]);
  const pageCount = pdf?.numPages ?? 0;
  const busy = suggesting || splitting;

  useEffect(() => {
    if (!open || !file) {
      return;
    }
    let cancelled = false;
    setPdf(null);
    setPdfError(null);
    setRows(null);
    setError(null);
    setRemoveSource(false);
    setProgress(null);
    loadPdf(file)
      .then((document) => {
        if (!cancelled) {
          setPdf(document);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPdfError('Não foi possível abrir o PDF. Verifique a conexão e tente de novo.');
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, file?.id]);

  useEffect(
    () => () => {
      void pdf?.loadingTask.destroy();
    },
    [pdf],
  );

  function close() {
    if (!busy) {
      onClose();
    }
  }

  async function suggest() {
    if (!file || !pdf) {
      return;
    }
    setSuggesting(true);
    setError(null);
    const result = await onSuggest(file);
    setSuggesting(false);
    if (!result.ok) {
      setError(aiSuggestionErrorMessage(result.error, {
        forbidden: 'Só administradores podem separar arquivos em partes.',
      }));
      return;
    }
    const segments = normalizePartSplitSegments(result.value, pdf.numPages);
    if (segments.length === 0) {
      setError('A IA não encontrou partes separadas neste PDF. Marque os trechos manualmente.');
      setRows(toRows([emptySegment(1)]));
      return;
    }
    setRows(toRows(segments));
  }

  function emptySegment(startPage: number): PartSplitSegment {
    return {
      label: '',
      startPage,
      endPage: Math.max(startPage, pageCount),
      partId: null,
      partDivisionId: null,
    };
  }

  function startManually() {
    setError(null);
    setRows(toRows([emptySegment(1)]));
  }

  function patchRow(key: string, patch: Partial<PartSplitSegment>) {
    setRows((current) => current?.map((row) => (row.key === key ? { ...row, ...patch } : row)) ?? null);
  }

  function addRow() {
    setRows((current) => {
      const list = current ?? [];
      const lastEnd = list.reduce((max, row) => Math.max(max, row.endPage), 0);
      const start = Math.min(lastEnd + 1, Math.max(pageCount, 1));
      return [...list, ...toRows([{ ...emptySegment(start), endPage: start }])];
    });
  }

  function removeRow(key: string) {
    setRows((current) => current?.filter((row) => row.key !== key) ?? null);
  }

  async function submit() {
    if (!file || !rows) {
      return;
    }
    const segments: PartSplitSegment[] = rows.map((row) => ({
      label: row.label.trim(),
      startPage: row.startPage,
      endPage: row.endPage,
      partId: row.partId,
      partDivisionId: row.partDivisionId,
    }));
    const validation = validatePartSplitSegments(segments, pageCount);
    if (validation) {
      setError(SPLIT_ERRORS[validation]);
      return;
    }
    setError(null);
    setSplitting(true);
    const splitError = await onSplit(file, { segments, pageCount, removeSource }, setProgress);
    setSplitting(false);
    if (splitError) {
      setError(splitError);
      return;
    }
    onClose();
  }

  const uncovered = rows && pageCount > 0 ? partSplitUncoveredPages(rows, pageCount) : [];

  const intro = (
    <div className="space-y-4">
      <p className="text-sm text-text">
        Use quando este PDF traz várias partes, uma depois da outra. Cada trecho vira um arquivo
        próprio, ligado à sua parte, e cada músico passa a ver só o que é dele.
      </p>
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-primary/10 px-3 py-2.5">
        <button
          type="button"
          onClick={() => void suggest()}
          disabled={!pdf || busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          <IconSparkles className="h-4 w-4" />
          {suggesting ? 'Analisando o PDF…' : 'Sugerir partes com IA'}
        </button>
        <FieldHelp label="Sugerir partes com IA">
          <p>
            A IA identifica onde começa cada parte e qual instrumento ou voz do grupo corresponde a
            ela. Nada é criado antes de você revisar.
          </p>
          <p className="mt-1">{AI_ANALYSIS_COST_NOTE}</p>
        </FieldHelp>
        <button
          type="button"
          onClick={startManually}
          disabled={!pdf || busy}
          className="rounded-lg bg-surface px-3 py-2 text-sm font-medium text-text disabled:opacity-60"
        >
          Marcar manualmente
        </button>
      </div>
      {!pdf && !pdfError && <p className="text-sm text-muted">Abrindo o PDF…</p>}
      {pdfError && <p className="text-sm text-red-600">{pdfError}</p>}
    </div>
  );

  const review = rows && pdf && (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {pageCount} {pageCount === 1 ? 'página' : 'páginas'} no PDF. Confira o nome, as páginas e a
        parte de cada trecho.
      </p>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.key} className="flex gap-3 rounded-lg border border-border bg-surface p-2">
            <div className="hidden shrink-0 overflow-hidden rounded border border-border bg-white sm:block">
              {row.startPage >= 1 && row.startPage <= pageCount ? (
                <PdfPageThumbnail pdf={pdf} pageNumber={row.startPage} maxWidth={64} />
              ) : (
                <div className="h-20 w-16" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  value={row.label}
                  onChange={(event) => patchRow(row.key, { label: event.target.value })}
                  placeholder="Nome do arquivo (ex.: Flauta 1)"
                  aria-label="Nome do trecho"
                  disabled={busy}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  disabled={busy}
                  aria-label={`Remover ${row.label || 'trecho'}`}
                  className="shrink-0 rounded-lg p-2 text-muted hover:bg-bg hover:text-red-600 disabled:opacity-60"
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-1 text-muted">
                  Páginas
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={row.startPage}
                    onChange={(event) => patchRow(row.key, { startPage: Number(event.target.value) })}
                    aria-label="Página inicial"
                    disabled={busy}
                    className="w-16 rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-text"
                  />
                  a
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={row.endPage}
                    onChange={(event) => patchRow(row.key, { endPage: Number(event.target.value) })}
                    aria-label="Página final"
                    disabled={busy}
                    className="w-16 rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-text"
                  />
                </label>
                <div className="min-w-[12rem] flex-1">
                  <PartSelect
                    value={partOptionId(row.partId, row.partDivisionId)}
                    onChange={(value) => {
                      const [partId, divisionId] = value.split('|');
                      patchRow(row.key, {
                        partId: partId || null,
                        partDivisionId: divisionId || null,
                      });
                    }}
                    options={partOptions}
                    emptyLabel="Todas as partes (geral)"
                    panel="inline"
                    disabled={busy}
                    aria-label="Parte do trecho"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={addRow}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-3 py-2 text-sm font-medium text-text disabled:opacity-60"
      >
        <IconPlus className="h-4 w-4" />
        Adicionar trecho
      </button>
      {uncovered.length > 0 && (
        <p className="rounded-lg bg-surface px-3 py-2 text-sm text-muted">
          Ficam de fora: {uncovered.length === 1 ? 'página' : 'páginas'} {formatPages(uncovered)}.
        </p>
      )}
      <label className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2.5 text-sm text-text">
        <input
          type="checkbox"
          checked={removeSource}
          onChange={(event) => setRemoveSource(event.target.checked)}
          disabled={busy}
          className="mt-0.5"
        />
        <span>
          Arquivar o PDF completo depois de separar
          <span className="block text-xs text-muted">
            Se ficar, todos os músicos da obra continuam vendo o arquivo completo, e ele segue
            ocupando espaço junto com as partes.
          </span>
        </span>
      </label>
    </div>
  );

  return (
    <Modal open={open} onClose={close} title="Separar em partes" size="lg">
      <div className="space-y-4">
        {file && <p className="truncate text-sm font-medium text-text">{file.title}</p>}
        {rows ? review : intro}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="rounded-lg border border-border px-3 py-2 text-sm"
          >
            Cancelar
          </button>
          {rows && (
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || rows.length === 0}
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {splitting
                ? progress
                  ? `Enviando ${Math.min(progress.done + 1, progress.total)} de ${progress.total}…`
                  : 'Recortando o PDF…'
                : `Criar ${rows.length} ${rows.length === 1 ? 'arquivo' : 'arquivos'}`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
