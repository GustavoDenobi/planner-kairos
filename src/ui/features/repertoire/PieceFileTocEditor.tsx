import { useCallback, useEffect, useState } from 'react';

import type { SuggestedTocEntry } from '@/application/ports';
import type {
  CreatePieceFileTocEntryInput,
  PieceFileTocEntry,
  UpdatePieceFileTocEntryInput,
} from '@/domain/repertoire';

import { FieldHelp } from '@/ui/components/FieldHelp';
import { IconCheck, IconCrosshair, IconLock, IconSparkles } from '@/ui/components/icons';
import { IntegerInput } from '@/ui/components/IntegerInput';
import { Modal } from '@/ui/components/Modal';
import { SortableDragHandle, SortableList } from '@/ui/components/SortableList';

export type TocPickResult = {
  pageNumber: number;
  y: number;
  x?: number;
};

type DraftTocEntry = {
  label: string;
  targetPageNumber: number;
  targetX: number | null;
  targetY: number | null;
  endPageNumber: string;
};

type TocSuggestionResult =
  | { ok: true; value: SuggestedTocEntry[] }
  | { ok: false; error: string };

const TOC_SUGGESTION_ERRORS: Record<string, string> = {
  forbidden: 'Você não tem permissão para editar o sumário desta partitura.',
  not_found: 'Arquivo não encontrado.',
  not_a_pdf: 'Só dá para sugerir lições para arquivos PDF.',
  too_large: 'O PDF é grande demais para a análise automática (máximo de 50 MB).',
  rate_limited: 'Muitas análises seguidas. Tente de novo em alguns minutos.',
  ai_busy:
    'O serviço de IA está sobrecarregado neste momento. Tente de novo em alguns minutos ou adicione as lições manualmente.',
  not_configured: 'A sugestão de lições ainda não está configurada no servidor.',
  not_authenticated: 'Sua sessão expirou. Entre de novo para continuar.',
};

type SuggestionRow = SuggestedTocEntry & {
  key: string;
  selected: boolean;
  /** Já existe uma entrada igual no sumário. */
  duplicate: boolean;
};

function normalizeLabel(label: string): string {
  return label.trim().toLocaleLowerCase('pt-BR');
}

function buildSuggestionRows(
  suggestions: SuggestedTocEntry[],
  entries: PieceFileTocEntry[],
  numPages: number,
): SuggestionRow[] {
  const existing = new Set(
    entries.map((entry) => `${entry.targetPageNumber}:${normalizeLabel(entry.label)}`),
  );
  return suggestions
    .filter((suggestion) => numPages < 1 || suggestion.pageNumber <= numPages)
    .map((suggestion, index) => {
      const duplicate = existing.has(
        `${suggestion.pageNumber}:${normalizeLabel(suggestion.label)}`,
      );
      return { ...suggestion, key: String(index), selected: !duplicate, duplicate };
    });
}

type PieceFileTocEditorProps = {
  open: boolean;
  entries: PieceFileTocEntry[];
  numPages: number;
  currentPage: number;
  pickActive: boolean;
  lastPick: TocPickResult | null;
  onPickConsumed: () => void;
  onClose: () => void;
  onRequestPick: (active: boolean) => void;
  onCreate: (input: Omit<CreatePieceFileTocEntryInput, 'pieceFileId'>) => Promise<void>;
  onUpdate: (id: string, input: UpdatePieceFileTocEntryInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onReorder: (orderedIds: string[]) => Promise<void>;
  /** Pede à IA as lições do PDF. Sem esta função, o botão de sugestão não aparece. */
  onSuggest?: () => Promise<TocSuggestionResult>;
  /** Cria várias entradas de uma vez e devolve quantas foram criadas. */
  onCreateMany?: (
    inputs: Omit<CreatePieceFileTocEntryInput, 'pieceFileId'>[],
  ) => Promise<number>;
};

function emptyDraft(currentPage: number): DraftTocEntry {
  return {
    label: '',
    targetPageNumber: currentPage,
    targetX: null,
    targetY: null,
    endPageNumber: '',
  };
}

export function PieceFileTocEditor({
  open,
  entries,
  numPages,
  currentPage,
  pickActive,
  lastPick,
  onPickConsumed,
  onClose,
  onRequestPick,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
  onSuggest,
  onCreateMany,
}: PieceFileTocEditorProps) {
  const [mode, setMode] = useState<'list' | 'add' | 'edit' | 'suggest'>('list');
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftTocEntry>(() => emptyDraft(currentPage));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lastPick || !pickActive) {
      return;
    }
    setDraft((current) => ({
      ...current,
      targetPageNumber: lastPick.pageNumber,
      targetX: lastPick.x ?? 0.5,
      targetY: lastPick.y,
    }));
    onPickConsumed();
    onRequestPick(false);
  }, [lastPick, onPickConsumed, onRequestPick, pickActive]);

  useEffect(() => {
    if (!open) {
      setMode('list');
      setEditingId(null);
      setDraft(emptyDraft(currentPage));
      setError(null);
      setSuggestions([]);
      onRequestPick(false);
    }
  }, [open, currentPage, onRequestPick]);

  const handleSuggest = async () => {
    if (!onSuggest) {
      return;
    }
    setMode('suggest');
    setSuggesting(true);
    setSuggestions([]);
    setError(null);
    try {
      const result = await onSuggest();
      if (!result.ok) {
        setError(
          TOC_SUGGESTION_ERRORS[result.error] ??
            'Não foi possível analisar o PDF agora. Tente de novo.',
        );
        return;
      }
      const rows = buildSuggestionRows(result.value, entries, numPages);
      setSuggestions(rows);
      if (rows.length === 0) {
        setError('A IA não encontrou lições neste PDF. Adicione as entradas manualmente.');
      }
    } catch {
      setError('Não foi possível analisar o PDF agora. Tente de novo.');
    } finally {
      setSuggesting(false);
    }
  };

  const handleAddSuggestions = async () => {
    const selected = suggestions.filter((row) => row.selected);
    if (selected.length === 0) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const inputs = selected.map((row) => ({
        label: row.label,
        targetPageNumber: row.pageNumber,
        targetX: row.targetY != null ? row.targetX : null,
        targetY: row.targetY,
        endPageNumber: null,
      }));
      let created = 0;
      if (onCreateMany) {
        created = await onCreateMany(inputs);
      } else {
        for (const input of inputs) {
          await onCreate(input);
          created += 1;
        }
      }
      if (created < inputs.length) {
        setError(`${created} de ${inputs.length} lições foram adicionadas. Confira o sumário.`);
      }
      setSuggestions([]);
      setMode('list');
    } catch {
      setError('Não foi possível adicionar as lições.');
    } finally {
      setBusy(false);
    }
  };

  const startAdd = () => {
    setDraft(emptyDraft(currentPage));
    setEditingId(null);
    setMode('add');
    setError(null);
  };

  const startEdit = (entry: PieceFileTocEntry) => {
    setDraft({
      label: entry.label,
      targetPageNumber: entry.targetPageNumber,
      targetX: entry.targetX,
      targetY: entry.targetY,
      endPageNumber: entry.endPageNumber != null ? String(entry.endPageNumber) : '',
    });
    setEditingId(entry.id);
    setMode('edit');
    setError(null);
  };

  const handleSave = async () => {
    if (!draft.label.trim()) {
      setError('Informe um título para a entrada.');
      return;
    }
    if (draft.targetPageNumber < 1 || draft.targetPageNumber > numPages) {
      setError(`A página inicial deve estar entre 1 e ${numPages}.`);
      return;
    }

    const endPage = draft.endPageNumber.trim()
      ? Number.parseInt(draft.endPageNumber, 10)
      : null;
    if (endPage != null && (endPage < 1 || endPage > numPages || endPage < draft.targetPageNumber)) {
      setError(`A página final deve estar entre ${draft.targetPageNumber} e ${numPages}.`);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (mode === 'add') {
        await onCreate({
          label: draft.label.trim(),
          targetPageNumber: draft.targetPageNumber,
          targetX: draft.targetY != null ? draft.targetX : null,
          targetY: draft.targetY,
          endPageNumber: endPage,
        });
      } else if (mode === 'edit' && editingId) {
        await onUpdate(editingId, {
          label: draft.label.trim(),
          targetPageNumber: draft.targetPageNumber,
          targetX: draft.targetY != null ? draft.targetX : null,
          targetY: draft.targetY,
          endPageNumber: endPage,
        });
      }
      setMode('list');
      setEditingId(null);
      onRequestPick(false);
    } catch {
      setError('Não foi possível salvar a entrada.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await onDelete(id);
    } catch {
      setError('Não foi possível excluir a entrada.');
    } finally {
      setBusy(false);
    }
  };

  const handleReorder = useCallback(
    async (items: PieceFileTocEntry[]) => {
      await onReorder(items.map((item) => item.id));
    },
    [onReorder],
  );

  const formView = (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-text" htmlFor="toc-label">
          Título
        </label>
        <input
          id="toc-label"
          type="text"
          value={draft.label}
          onChange={(event) => setDraft((current) => ({ ...current, label: event.target.value }))}
          placeholder="Ex.: Lição 4"
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-text" htmlFor="toc-target-page">
          Página inicial
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <IntegerInput
            id="toc-target-page"
            min={1}
            max={numPages}
            value={draft.targetPageNumber}
            onChange={(targetPageNumber) =>
              setDraft((current) => ({
                ...current,
                targetPageNumber,
                targetX: null,
                targetY: null,
              }))
            }
            className="w-24 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
          />
          <button
            type="button"
            onClick={() =>
              setDraft((current) => ({
                ...current,
                targetPageNumber: currentPage,
                targetX: null,
                targetY: null,
              }))
            }
            className="rounded-lg border border-border px-3 py-2 text-sm text-text"
          >
            Usar página atual
          </button>
          <button
            type="button"
            onClick={() => onRequestPick(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${
              pickActive
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-text'
            }`}
          >
            <IconCrosshair className="h-4 w-4" />
            {pickActive ? 'Toque na partitura…' : 'Definir posição na página'}
          </button>
        </div>
        {draft.targetY != null && (
          <p className="mt-1 text-xs text-muted">
            Posição marcada na página {draft.targetPageNumber}.
            <button
              type="button"
              onClick={() => setDraft((current) => ({ ...current, targetX: null, targetY: null }))}
              className="ml-2 text-primary hover:underline"
            >
              Remover posição
            </button>
          </p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-text" htmlFor="toc-end-page">
          Página final (opcional)
        </label>
        <input
          id="toc-end-page"
          type="number"
          min={1}
          max={numPages}
          value={draft.endPageNumber}
          onChange={(event) =>
            setDraft((current) => ({ ...current, endPageNumber: event.target.value }))
          }
          placeholder="Mesma que a inicial"
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setMode('list');
            setEditingId(null);
            onRequestPick(false);
          }}
          className="rounded-lg border border-border px-3 py-2 text-sm text-text"
        >
          Voltar
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSave()}
          className="rounded-lg border border-primary bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Salvar
        </button>
      </div>
    </div>
  );

  const selectedCount = suggestions.filter((row) => row.selected).length;
  const suggestView = (
    <div className="space-y-4">
      {suggesting ? (
        <div className="space-y-1 rounded-lg bg-bg px-3 py-4 text-center">
          <p className="text-sm font-medium text-text">Analisando o PDF…</p>
          <p className="text-xs text-muted">Isso costuma levar alguns segundos.</p>
        </div>
      ) : (
        suggestions.length > 0 && (
          <>
            <p className="text-sm text-muted">
              Confira as lições encontradas e desmarque o que não for lição.
            </p>
            <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto">
              {suggestions.map((row) => (
                <li key={row.key}>
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${
                      row.selected ? 'bg-primary/10' : 'bg-bg'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(event) =>
                        setSuggestions((current) =>
                          current.map((item) =>
                            item.key === row.key
                              ? { ...item, selected: event.target.checked }
                              : item,
                          ),
                        )
                      }
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-text">
                        {row.label}
                      </span>
                      <span className="block text-xs text-muted">
                        p. {row.pageNumber}
                        {row.targetY != null ? ' · posição marcada' : ''}
                        {row.duplicate ? ' · já está no sumário' : ''}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setMode('list');
            setSuggestions([]);
            setError(null);
          }}
          disabled={busy}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
        >
          Voltar
        </button>
        {!suggesting && suggestions.length === 0 && error && (
          <button
            type="button"
            onClick={() => void handleSuggest()}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
          >
            Tentar de novo
          </button>
        )}
        {suggestions.length > 0 && (
          <button
            type="button"
            disabled={busy || selectedCount === 0}
            onClick={() => void handleAddSuggestions()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            <IconCheck className="h-4 w-4" />
            {busy
              ? 'Adicionando…'
              : `Adicionar ${selectedCount} ${selectedCount === 1 ? 'lição' : 'lições'}`}
          </button>
        )}
      </div>
    </div>
  );

  const listView = (
    <div className="space-y-4">
      {onSuggest && (
        <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2.5">
          <button
            type="button"
            onClick={() => void handleSuggest()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            <IconSparkles className="h-4 w-4" />
            Sugerir lições com IA
          </button>
          <FieldHelp label="Sugerir lições com IA">
            <p>
              A IA lê o PDF e sugere onde cada lição começa, ignorando capa, prefácio e índice.
            </p>
            <p className="mt-1">Nada é salvo antes de você revisar e confirmar.</p>
          </FieldHelp>
        </div>
      )}
      {entries.length === 0 ? (
        <p className="text-sm text-muted">
          Nenhuma entrada no sumário. Adicione entradas para indexar este PDF.
        </p>
      ) : (
        <SortableList
          items={entries}
          onReorder={(items) => void handleReorder(items)}
          ariaLabel="Reordenar lições do sumário"
          className="space-y-2"
          renderItem={(entry, handle) => (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
              <SortableDragHandle {...handle} label={`Reordenar ${entry.label}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-text">{entry.label}</p>
                <p className="text-xs text-muted">
                  p. {entry.targetPageNumber}
                  {entry.endPageNumber != null && entry.endPageNumber !== entry.targetPageNumber
                    ? `–${entry.endPageNumber}`
                    : ''}
                  {entry.targetY != null ? ' · posição marcada' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => startEdit(entry)}
                className="rounded-lg border border-border px-2 py-1 text-xs text-text"
              >
                Editar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(entry.id)}
                className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-700"
              >
                Excluir
              </button>
            </div>
          )}
        />
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );

  return (
    <Modal
      open={open && !pickActive}
      onClose={onClose}
      title={
        mode === 'list'
          ? 'Editar sumário'
          : mode === 'add'
            ? 'Nova entrada'
            : mode === 'suggest'
              ? 'Lições sugeridas'
              : 'Editar entrada'
      }
      headerActions={
        mode === 'list' ? (
          <button
            type="button"
            onClick={startAdd}
            className="rounded-lg border border-border px-2 py-1 text-sm font-medium text-text hover:bg-bg"
          >
            Adicionar
          </button>
        ) : undefined
      }
    >
      {mode === 'list' ? listView : mode === 'suggest' ? suggestView : formView}
    </Modal>
  );
}

type PieceFileTocPanelProps = {
  open: boolean;
  entries: PieceFileTocEntry[];
  canManage: boolean;
  onClose: () => void;
  onEntryPress: (entry: PieceFileTocEntry) => void;
  onEdit: () => void;
  /** Liberação gradual: lições ainda não liberadas aparecem com cadeado. */
  lockedEntryIds?: ReadonlySet<string>;
};

export function PieceFileTocPanel({
  open,
  entries,
  lockedEntryIds,
  canManage,
  onClose,
  onEntryPress,
  onEdit,
}: PieceFileTocPanelProps) {
  return (
    <Modal open={open} onClose={onClose} title="Sumário">
      <div className="space-y-3">
        {entries.length === 0 ? (
          <p className="text-sm text-muted">Este PDF ainda não tem sumário configurado.</p>
        ) : (
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {entries.map((entry) => {
              const locked = lockedEntryIds?.has(entry.id) ?? false;
              return (
              <li key={entry.id}>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    onEntryPress(entry);
                    onClose();
                  }}
                  title={locked ? 'Lição ainda não liberada pelo professor' : undefined}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm ${
                    locked ? 'cursor-not-allowed bg-surface-muted' : 'hover:bg-surface-muted'
                  }`}
                >
                  <span
                    className={`inline-flex min-w-0 items-center gap-1.5 font-medium ${
                      locked ? 'text-muted' : 'text-text'
                    }`}
                  >
                    {locked && <IconLock className="h-4 w-4 shrink-0" aria-label="Bloqueada" />}
                    <span className="truncate">{entry.label}</span>
                  </span>
                  <span className="shrink-0 text-muted">
                    p. {entry.targetPageNumber}
                    {entry.endPageNumber != null && entry.endPageNumber !== entry.targetPageNumber
                      ? `–${entry.endPageNumber}`
                      : ''}
                  </span>
                </button>
              </li>
              );
            })}
          </ul>
        )}

        {canManage && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit();
            }}
            className="w-full rounded-lg border border-border px-3 py-2 text-sm text-text"
          >
            {entries.length === 0 ? 'Configurar sumário' : 'Editar sumário'}
          </button>
        )}
      </div>
    </Modal>
  );
}
